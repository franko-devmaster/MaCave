import { Injectable, signal } from '@angular/core';
import { CellarFilters, NO_FILTERS } from '../utils/cellar-filters';

/**
 * Réglages d'affichage de la liste de la cave, gardés le temps de la session : on les retrouve
 * en revenant d'une fiche. La vue (cave ou souhaits) vit, elle, dans l'adresse.
 */
@Injectable({ providedIn: 'root' })
export class CellarViewState {
  readonly filters = signal<CellarFilters>(NO_FILTERS);
  readonly query = signal('');
  readonly showEmptied = signal(false);
}
