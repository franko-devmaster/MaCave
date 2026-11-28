import { inject, Injectable } from '@angular/core';
import { DB_VERSION, MACAVE_DB, TABLE_NAMES, TableName } from '../db/schema';
import { DEVICE_ONLY_SETTINGS } from '../constants/settings-keys';
import { Setting } from '../models/reference';
import { Photo, StockMovement, Wine } from '../models/wine';
import { lastPricePaid, stockByWine } from '../utils/cellar';
import { arrayBufferToBase64, base64ToArrayBuffer } from '../utils/base64';

export const BACKUP_APP_ID = 'ma-cave';

export interface BackupFile {
  app: typeof BACKUP_APP_ID;
  schemaVersion: number;
  exportedAt: string;
  data: Record<TableName, unknown[]>;
}

/** Remplacer : vide l'application puis charge le fichier. Fusionner : ajoute ou met à jour par identifiant. */
export type RestoreMode = 'replace' | 'merge';

export class BackupFormatError extends Error {}

/** Export et import de toutes les données de l'application en un fichier JSON. */
@Injectable({ providedIn: 'root' })
export class BackupService {
  private readonly db = inject(MACAVE_DB);

  async createBackup(now: Date = new Date()): Promise<BackupFile> {
    const data = {} as Record<TableName, unknown[]>;
    await this.db.transaction('r', TABLE_NAMES.map((name) => this.db.table(name)), async () => {
      for (const name of TABLE_NAMES) {
        data[name] = await this.db.table(name).toArray();
      }
    });
    data.settings = (data.settings as Setting[]).filter((s) => !DEVICE_ONLY_SETTINGS.includes(s.key));
    data.photos = (data.photos as Photo[]).map(encodePhoto);
    data.wines = withStockSummary(data.wines as Wine[], data.stockMovements as StockMovement[]);
    return { app: BACKUP_APP_ID, schemaVersion: DB_VERSION, exportedAt: now.toISOString(), data };
  }

  async exportToFile(now: Date = new Date()): Promise<File> {
    const backup = await this.createBackup(now);
    return new File([JSON.stringify(backup, null, 2)], backupFileName(now), { type: 'application/json' });
  }

  /** Écrit le contenu d'une sauvegarde déjà validée. Les réglages propres à l'appareil sont toujours conservés. */
  async restore(backup: BackupFile, mode: RestoreMode): Promise<number> {
    const tables = TABLE_NAMES.map((name) => this.db.table(name));
    let count = 0;
    await this.db.transaction('rw', tables, async () => {
      const kept = await this.db.settings.where('key').anyOf([...DEVICE_ONLY_SETTINGS]).toArray();
      for (const name of TABLE_NAMES) {
        const rows = rowsToRestore(name, backup.data[name]);
        const table = this.db.table(name);
        if (mode === 'replace') {
          await table.clear();
        }
        await table.bulkPut(rows);
        count += rows.length;
      }
      await this.db.settings.bulkPut(kept);
    });
    return count;
  }

  async importFromText(text: string, mode: RestoreMode = 'replace'): Promise<number> {
    return this.restore(parseBackup(text), mode);
  }
}

export function backupFileName(date: Date): string {
  return `ma-cave-${date.toISOString().slice(0, 10)}.json`;
}

export function parseBackup(text: string): BackupFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupFormatError('fichier JSON illisible');
  }
  if (!isRecord(raw) || raw['app'] !== BACKUP_APP_ID) {
    throw new BackupFormatError("ce fichier n'est pas une sauvegarde Ma Cave");
  }
  const version = raw['schemaVersion'];
  if (typeof version !== 'number' || version < 1 || version > DB_VERSION) {
    throw new BackupFormatError('version de sauvegarde non prise en charge');
  }
  const data = raw['data'];
  if (!isRecord(data)) {
    throw new BackupFormatError('données absentes');
  }
  const tables = {} as Record<TableName, unknown[]>;
  for (const name of TABLE_NAMES) {
    const rows = data[name] ?? [];
    if (!Array.isArray(rows)) {
      throw new BackupFormatError(`table ${name} invalide`);
    }
    tables[name] = rows;
  }
  return {
    app: BACKUP_APP_ID,
    schemaVersion: version,
    exportedAt: typeof raw['exportedAt'] === 'string' ? raw['exportedAt'] : '',
    data: tables,
  };
}

/** Photo exportée : les octets deviennent une chaîne base64. */
export interface ExportedPhoto extends Omit<Photo, 'bytes'> {
  base64: string;
}

/** La vignette n'est pas exportée : elle se recalcule à partir de la photo. */
function encodePhoto(photo: Photo): ExportedPhoto {
  const rest: Partial<Photo> = { ...photo };
  delete rest.bytes;
  delete rest.thumbnail;
  return { ...(rest as Omit<Photo, 'bytes'>), base64: arrayBufferToBase64(photo.bytes) };
}

function decodePhotos(rows: unknown[]): Photo[] {
  return rows.flatMap((row) => {
    if (!isRecord(row) || typeof row['base64'] !== 'string' || typeof row['id'] !== 'string') {
      return [];
    }
    const { base64, ...rest } = row;
    return [{ ...(rest as Omit<Photo, 'bytes'>), bytes: base64ToArrayBuffer(base64 as string) }];
  });
}

/**
 * Résumé lisible ajouté à chaque vin exporté : bouteilles en cave et dernier prix payé.
 * Les mouvements de stock restent la source ; ces champs sont ignorés à l'import.
 */
export interface ExportedWineSummary {
  bottles: number;
  lastPricePaid: number | null;
}

const SUMMARY_KEYS: readonly (keyof ExportedWineSummary)[] = ['bottles', 'lastPricePaid'];

function withStockSummary(wines: Wine[], movements: StockMovement[]): (Wine & ExportedWineSummary)[] {
  const stock = stockByWine(movements);
  return wines.map((wine) => ({ ...wine, bottles: Math.max(0, stock.get(wine.id) ?? 0), lastPricePaid: lastPricePaid(movements, wine.id) }));
}

function withoutStockSummary(rows: unknown[]): unknown[] {
  return rows.map((row) => {
    if (!isRecord(row)) {
      return row;
    }
    const copy = { ...row };
    for (const key of SUMMARY_KEYS) {
      delete copy[key];
    }
    return copy;
  });
}

function rowsToRestore(name: TableName, rows: unknown[]): unknown[] {
  if (name === 'wines') {
    return withoutStockSummary(rows);
  }
  if (name === 'settings') {
    return withoutDeviceOnly(rows);
  }
  if (name === 'photos') {
    return decodePhotos(rows);
  }
  return rows;
}

function withoutDeviceOnly(rows: unknown[]): unknown[] {
  return rows.filter((row) => !(isRecord(row) && DEVICE_ONLY_SETTINGS.includes(String(row['key']))));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
