import { Directionality, Direction } from '@angular/cdk/bidi';
import {
  EnvironmentProviders,
  Injectable,
  OnDestroy,
  effect,
  inject,
  makeEnvironmentProviders,
  provideAppInitializer,
} from '@angular/core';
import {
  MAT_FORM_FIELD_DEFAULT_OPTIONS,
  MatFormFieldDefaultOptions,
} from '@angular/material/form-field';
import { MatIconRegistry } from '@angular/material/icon';
import { MAT_SELECT_CONFIG, MatSelectConfig } from '@angular/material/select';
import { MAT_TABS_CONFIG, MatTabsConfig } from '@angular/material/tabs';
import { DomSanitizer } from '@angular/platform-browser';
import { LanguageService } from '../i18n/language.service';

/**
 * Directionality that follows the active language, so Material overlays (dialogs, menus, selects,
 * toasts) and the table's sort arrows flip when the user switches between Arabic and English. CDK's
 * default reads `<html dir>` once at start-up and never updates.
 */
@Injectable()
export class LanguageDirectionality extends Directionality implements OnDestroy {
  private readonly language = inject(LanguageService);
  private readonly sync = effect(() => this.set(this.language.dir()));

  private set(dir: Direction): void {
    if (this.valueSignal() !== dir) {
      this.valueSignal.set(dir);
      this.change.emit(dir);
    }
  }

  override ngOnDestroy(): void {
    this.sync.destroy();
    super.ngOnDestroy();
  }
}

/**
 * Angular Material setup. The theme itself (colors, shape, density from the prototype) is in
 * `styles.scss`. Icons are Material Symbols (outlined) SVGs copied to `/icons` at build time and
 * loaded on demand: `<mat-icon svgIcon="group" />`.
 */
export function provideTheme(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: Directionality, useClass: LanguageDirectionality },
    {
      // Labels and errors come from `<app-form-field>`, so Material's own label and hint row stay out.
      provide: MAT_FORM_FIELD_DEFAULT_OPTIONS,
      useValue: {
        appearance: 'outline',
        subscriptSizing: 'dynamic',
        hideRequiredMarker: true,
      } satisfies MatFormFieldDefaultOptions,
    },
    {
      // An entry without a value, such as "All" or "—", is shown when it is chosen, and not an empty field.
      provide: MAT_SELECT_CONFIG,
      useValue: { canSelectNullableOptions: true } satisfies MatSelectConfig,
    },
    {
      provide: MAT_TABS_CONFIG,
      useValue: { stretchTabs: false, animationDuration: '0ms' } satisfies MatTabsConfig,
    },
    provideAppInitializer(() => {
      const registry = inject(MatIconRegistry);
      const sanitizer = inject(DomSanitizer);
      registry.addSvgIconResolver((name) =>
        /^[a-z0-9_]+$/.test(name)
          ? sanitizer.bypassSecurityTrustResourceUrl(`icons/${name}.svg`)
          : null,
      );
    }),
  ]);
}
