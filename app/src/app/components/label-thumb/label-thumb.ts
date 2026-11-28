import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { WineColor } from '../../models/wine';
import { ThumbnailService } from '../../services/thumbnail.service';

/** Aperçu de l'étiquette dans la liste ; sans photo, une bouteille à la couleur du vin. */
@Component({
  selector: 'app-label-thumb',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.--tint]': "'var(--wine-' + color() + ')'" },
  styles: `
    :host {
      display: flex;
      flex-shrink: 0;
      align-items: center;
      justify-content: center;
      width: 48px;
      height: 60px;
      overflow: hidden;
      border: 1px solid var(--color-border);
      border-radius: 6px;
      background: var(--color-surface);
      color: var(--tint);
    }

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  `,
  template: `
    @if (url(); as src) {
      <img [src]="src" alt="" />
    } @else {
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true">
        <path d="M10 2h4v4l2 3v12a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V9l2-3z" /><path d="M8 13h8" />
      </svg>
    }
  `,
})
export class LabelThumbComponent {
  readonly photoId = input<string | null>(null);
  readonly color = input.required<WineColor>();

  private readonly thumbnails = inject(ThumbnailService);
  protected readonly url = signal<string | null>(null);

  constructor() {
    effect(() => {
      const id = this.photoId();
      this.url.set(null);
      if (id) {
        void this.thumbnails.url(id).then((url) => {
          if (this.photoId() === id) {
            this.url.set(url);
          }
        });
      }
    });
  }
}
