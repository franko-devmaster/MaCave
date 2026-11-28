import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { BadgeIconComponent } from '../../components/badge-icon/badge-icon';
import { ColorDotComponent } from '../../components/color-dot/color-dot';
import { PageHeaderComponent } from '../../components/page-header/page-header';
import { WineRowComponent } from '../../components/wine-row/wine-row';
import { SettingsDatastore } from '../../datastore/settings.datastore';
import { TastingDatastore } from '../../datastore/tasting.datastore';
import { WineDatastore } from '../../datastore/wine.datastore';
import { WINE_COLORS, WineColor } from '../../models/wine';
import { daysWithoutExport, groupByColor, isExportDue, matchesSearch, Readiness } from '../../utils/cellar';
import { hasFilters, matchesFilters, NO_FILTERS, TasteFilter, toggleFilter } from '../../utils/cellar-filters';
import { CellarViewState } from '../../services/cellar-view-state.service';
import { pluralKey } from '../../utils/format';

@Component({
  selector: 'app-cave-page',
  imports: [PageHeaderComponent, WineRowComponent, ColorDotComponent, BadgeIconComponent, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './cave-page.scss',
  templateUrl: './cave-page.html',
})
export class CavePage {
  private readonly store = inject(WineDatastore);
  private readonly router = inject(Router);
  protected readonly starIds = this.store.starWineIds;
  private readonly drunkIds = this.store.drunkWineIds;
  private readonly settings = inject(SettingsDatastore);
  protected readonly rebuyIds = inject(TastingDatastore).rebuyWineIds;
  protected readonly whenChoices: readonly Readiness[] = ['soon', 'ready'];
  protected readonly tasteChoices: readonly TasteFilter[] = ['star', 'grand-cru'];

  protected readonly colors = WINE_COLORS;
  private readonly viewState = inject(CellarViewState);
  protected readonly query = this.viewState.query;
  protected readonly noFilters = NO_FILTERS;
  protected readonly filters = this.viewState.filters;
  protected readonly filtered = computed(() => hasFilters(this.filters()));
  protected readonly showEmptied = this.viewState.showEmptied;
  /** Vue choisie, gardée dans l'adresse (`?vue=souhaits`) pour la retrouver au retour d'une fiche. */
  readonly vue = input<string>();
  protected readonly view = computed<'cave' | 'souhaits'>(() => (this.vue() === 'souhaits' ? 'souhaits' : 'cave'));

  protected readonly summary = this.store.summary;
  protected readonly isEmpty = computed(() => this.store.wines().length === 0);
  protected readonly summaryParts = computed(() => {
    const { bottles, wines, drinkNow } = this.summary();
    const parts = [
      { key: pluralKey('cave.summary.bottles', bottles), count: bottles, accent: false },
      { key: pluralKey('cave.summary.wines', wines), count: wines, accent: false },
    ];
    if (drinkNow > 0) {
      parts.push({ key: pluralKey('cave.summary.drinkNow', drinkNow), count: drinkNow, accent: true });
    }
    return parts;
  });

  private readonly visible = computed(() =>
    this.store.entries().filter((e) => matchesSearch(e.wine, this.query()) && matchesFilters(e, this.filters(), this.starIds().has(e.wine.id), this.drunkIds().has(e.wine.id))),
  );
  /** Avec « Déjà bus », les vins épuisés et goûtés ailleurs rejoignent la liste : c'est leur historique qu'on cherche. */
  protected readonly groups = computed(() =>
    groupByColor(this.filters().drunk ? this.visible() : this.visible().filter((e) => e.bottles > 0)),
  );
  protected readonly emptied = computed(() =>
    this.visible()
      .filter((e) => e.bottles === 0 && !e.wine.wishlist && !this.filters().drunk)
      .sort((a, b) => a.wine.name.localeCompare(b.wine.name, 'fr')),
  );
  private readonly allWishes = computed(() => this.store.entries().filter((e) => e.wine.wishlist));
  protected readonly wishCount = computed(() => this.allWishes().length);
  protected readonly wishes = computed(() =>
    this.allWishes()
      .filter((e) => matchesSearch(e.wine, this.query()))
      .sort((a, b) => a.wine.name.localeCompare(b.wine.name, 'fr')),
  );
  protected readonly noResult = computed(() => !this.isEmpty() && this.groups().length === 0 && this.emptied().length === 0);

  protected readonly exportReminder = computed(() => {
    const wines = this.store.wines();
    const lastExportAt = this.settings.lastExportAt();
    const now = new Date();
    if (!isExportDue(lastExportAt, wines, now)) {
      return null;
    }
    return { key: lastExportAt ? 'cave.reminder.since' : 'cave.reminder.never', days: daysWithoutExport(lastExportAt, wines, now) };
  });

  protected toggleColor(color: WineColor): void {
    this.filters.update((f) => toggleFilter(f, 'colors', color));
  }

  protected toggleWhen(value: Readiness): void {
    this.filters.update((f) => toggleFilter(f, 'when', value));
  }

  protected toggleDrunk(): void {
    this.filters.update((f) => ({ ...f, drunk: !f.drunk }));
  }

  protected toggleTaste(value: TasteFilter): void {
    this.filters.update((f) => toggleFilter(f, 'taste', value));
  }

  protected showView(view: 'cave' | 'souhaits'): void {
    void this.router.navigate([], { queryParams: { vue: view === 'souhaits' ? 'souhaits' : null }, replaceUrl: true });
  }

  protected onSearch(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }
}
