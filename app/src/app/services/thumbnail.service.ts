import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { PhotoRepository } from '../db/photo.repository';
import { PDF_MEDIA_TYPE, Photo } from '../models/wine';
import { labelCrop } from '../utils/label-crop';

/** Vignette en pixels : 48 × 60 affichés, dessinés au double pour l'écran Retina. */
export const THUMB_WIDTH = 96;
export const THUMB_HEIGHT = 120;
export const THUMB_QUALITY = 0.8;

/**
 * Aperçus d'étiquette pour la liste de la cave. La vignette est recadrée sur l'étiquette,
 * enregistrée avec la photo à la première demande, puis gardée en mémoire pour la session.
 */
@Injectable({ providedIn: 'root' })
export class ThumbnailService {
  private readonly document = inject(DOCUMENT);
  private readonly repository = inject(PhotoRepository);
  private readonly urls = new Map<string, Promise<string | null>>();

  /** URL de la vignette de cette photo, ou null si elle n'existe pas ou ne se dessine pas. */
  url(photoId: string): Promise<string | null> {
    let url = this.urls.get(photoId);
    if (!url) {
      url = this.create(photoId);
      this.urls.set(photoId, url);
    }
    return url;
  }

  private async create(photoId: string): Promise<string | null> {
    const photo = await this.repository.get(photoId);
    if (!photo || photo.mediaType === PDF_MEDIA_TYPE) {
      return null;
    }
    let thumbnail = photo.thumbnail ?? null;
    if (!thumbnail) {
      thumbnail = await this.render(photo);
      if (thumbnail) {
        await this.repository.saveThumbnail(photoId, thumbnail);
      }
    }
    return thumbnail ? URL.createObjectURL(new Blob([thumbnail], { type: 'image/jpeg' })) : null;
  }

  private async render(photo: Photo): Promise<ArrayBuffer | null> {
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(new Blob([photo.bytes], { type: photo.mediaType }));
    } catch {
      return null;
    }
    try {
      const crop = labelCrop(bitmap.width, bitmap.height);
      const canvas = this.document.createElement('canvas');
      canvas.width = THUMB_WIDTH;
      canvas.height = THUMB_HEIGHT;
      const context = canvas.getContext('2d');
      if (!context) {
        return null;
      }
      context.drawImage(bitmap, crop.x, crop.y, crop.width, crop.height, 0, 0, THUMB_WIDTH, THUMB_HEIGHT);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', THUMB_QUALITY));
      return blob ? await blob.arrayBuffer() : null;
    } finally {
      bitmap.close();
    }
  }
}
