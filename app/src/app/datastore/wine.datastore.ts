import { computed, inject, Injectable, signal } from '@angular/core';
import { ReferenceRepository } from '../db/reference.repository';
import { Purchase, WineRepository } from '../db/wine.repository';
import { PhotoInput, StockMovement, Wine, WineAdvice, WineInput } from '../models/wine';
import { TastingDatastore } from './tasting.datastore';
import { starWineIds } from '../utils/badges';
import { buildEntries, CellarEntry, findDuplicate, lastPricePaid, summarize } from '../utils/cellar';

export interface WineDetail extends CellarEntry {
  lastPrice: number | null;
}

/** Stock et prix tels que saisis en modifiant la fiche. */
export interface StockCorrection {
  bottles: number;
  pricePaid: number | null;
}

/** État de la cave : vins et mouvements de stock, dérivations en signaux. */
@Injectable({ providedIn: 'root' })
export class WineDatastore {
  private readonly repository = inject(WineRepository);
  private readonly references = inject(ReferenceRepository);
  private readonly tastings = inject(TastingDatastore);

  private readonly winesSignal = signal<Wine[]>([]);
  private readonly movementsSignal = signal<StockMovement[]>([]);

  readonly wines = this.winesSignal.asReadonly();
  readonly movements = this.movementsSignal.asReadonly();
  readonly entries = computed(() => buildEntries(this.winesSignal(), this.movementsSignal(), new Date().getFullYear()));
  readonly summary = computed(() => summarize(this.entries()));
  /** Vins qui vous conviennent le mieux : bien notés, ou jugés très proches de vos goûts par Claude. */
  readonly starWineIds = computed(() => starWineIds(this.winesSignal(), this.tastings.tastings()));
  /** Vins déjà bus : au moins une bouteille ouverte ou une dégustation notée (vin goûté ailleurs compris). */
  readonly drunkWineIds = computed(
    () =>
      new Set([
        ...this.movementsSignal()
          .filter((m) => m.reason === 'ouverture')
          .map((m) => m.wineId),
        ...this.tastings.tastings().map((t) => t.wineId),
      ]),
  );

  async load(): Promise<void> {
    const [wines, movements] = await Promise.all([this.repository.listWines(), this.repository.listMovements()]);
    this.winesSignal.set(wines);
    this.movementsSignal.set(movements);
  }

  detail(id: string): WineDetail | null {
    const entry = this.entries().find((e) => e.wine.id === id);
    return entry ? { ...entry, lastPrice: lastPricePaid(this.movementsSignal(), id) } : null;
  }

  /** Vin déjà en cave correspondant à la saisie (même nom, producteur et millésime), ou null. */
  findDuplicate(input: Pick<WineInput, 'name' | 'producer' | 'vintage'>): Wine | null {
    return findDuplicate(input, this.winesSignal());
  }

  async create(input: WineInput, purchase: Purchase, photo: PhotoInput | null = null): Promise<Wine> {
    const { wine, movement } = await this.repository.create(input, purchase, photo);
    await this.references.remember(input.country, input.region, input.grapes);
    this.winesSignal.update((wines) => [...wines, wine]);
    this.movementsSignal.update((movements) => [...movements, movement]);
    return wine;
  }

  /**
   * Enregistre la fiche et, si fourni, le stock et le prix corrigés : un écart de stock devient
   * un mouvement `correction`, un nouveau prix remplace celui du dernier achat.
   */
  /** Vin goûté ou vu en magasin, sur la liste de souhaits, sans bouteille en cave. */
  async createWish(input: WineInput, photo: PhotoInput | null = null): Promise<Wine> {
    const wine = await this.repository.createWish(input, photo);
    await this.references.remember(input.country, input.region, input.grapes);
    this.winesSignal.update((wines) => [...wines, wine]);
    return wine;
  }

  async setWishlist(id: string, wishlist: boolean): Promise<void> {
    this.replace(await this.repository.setWishlist(id, wishlist));
  }

  async update(id: string, input: WineInput, stock: StockCorrection | null = null): Promise<Wine> {
    const before = this.detail(id);
    const wine = await this.repository.update(id, input);
    await this.references.remember(input.country, input.region, input.grapes);
    this.replace(wine);
    if (stock && before) {
      const delta = stock.bottles - before.bottles;
      if (delta !== 0) {
        await this.addMovement(id, delta, 'correction');
      }
      if (stock.pricePaid !== before.lastPrice) {
        const movement = await this.repository.setLastPrice(id, stock.pricePaid);
        this.movementsSignal.update((movements) => [...movements.filter((m) => m.id !== movement.id), movement]);
      }
    }
    return wine;
  }

  async remove(id: string): Promise<void> {
    await this.repository.remove(id);
    this.tastings.forgetWine(id);
    this.winesSignal.update((wines) => wines.filter((w) => w.id !== id));
    this.movementsSignal.update((movements) => movements.filter((m) => m.wineId !== id));
  }

  /** −1 bouteille. Refusé si le stock est déjà à zéro. */
  async open(id: string): Promise<StockMovement | null> {
    if ((this.detail(id)?.bottles ?? 0) <= 0) {
      return null;
    }
    return this.addMovement(id, -1, 'ouverture');
  }

  async buy(id: string, pricePaid: number | null = null, quantity = 1): Promise<StockMovement> {
    return this.addMovement(id, quantity, 'achat', pricePaid);
  }

  async setAdvice(id: string, advice: WineAdvice): Promise<void> {
    await this.repository.setAdvice(id, advice);
    this.winesSignal.update((wines) => wines.map((w) => (w.id === id ? { ...w, advice } : w)));
  }

  async setPhoto(id: string, photo: PhotoInput, keepPreviousAsInfo = false): Promise<void> {
    this.replace(await this.repository.attachPhoto(id, photo, keepPreviousAsInfo));
  }

  async setInfo(id: string, file: PhotoInput): Promise<void> {
    this.replace(await this.repository.attachInfo(id, file));
  }

  async removeInfo(id: string): Promise<void> {
    this.replace(await this.repository.removeInfo(id));
  }

  private replace(wine: Wine): void {
    this.winesSignal.update((wines) => wines.map((w) => (w.id === wine.id ? wine : w)));
  }

  async undoMovement(movementId: string): Promise<void> {
    await this.repository.deleteMovement(movementId);
    this.movementsSignal.update((movements) => movements.filter((m) => m.id !== movementId));
  }

  /** Toute entrée de bouteilles retire le vin de la liste de souhaits : il est désormais en cave. */
  private async addMovement(id: string, delta: number, reason: StockMovement['reason'], pricePaid: number | null = null): Promise<StockMovement> {
    const movement = await this.repository.addMovement(id, delta, reason, pricePaid);
    this.movementsSignal.update((movements) => [...movements, movement]);
    if (delta > 0 && this.winesSignal().find((w) => w.id === id)?.wishlist) {
      await this.setWishlist(id, false);
    }
    return movement;
  }
}
