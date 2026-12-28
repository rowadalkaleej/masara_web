import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ReviewBadge, StatusBadge, Tag, Translate, translationChanges } from '@shared';
import { EntryName } from '../data-access/catalog.api';
import { EntryCard } from './entry-card';
import { sectionsText, settingText } from './template-settings';

/** An IEP template of the catalog as a card. */
@Component({
  selector: 'app-catalog-template-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, EntryCard, ReviewBadge, StatusBadge, Tag],
  template: `
    @let t = template();
    <app-entry-card
      route="/catalog/iep-templates"
      [entry]="t"
      [note]="note()"
      [facts]="facts()"
      [level]="level()"
    >
      @if (!t.isActive) {
        <app-status-badge status="inactive" />
      } @else if (isStandard()) {
        <app-tag tone="primary">{{ 'catalog.iepTemplates.standard' | transloco }}</app-tag>
      } @else if (defaultOf() !== null) {
        <app-tag tone="primary">{{
          'catalog.ageRanges.defaultTemplate' | transloco
        }}</app-tag>&ngsp;
        <bdi>{{ defaultOf() }}</bdi>
      } @else {
        <app-status-badge status="active" />
      }
      @if (!t.isReviewed) {
        <app-review-badge />
      }
    </app-entry-card>
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
      block-size: 100%;
    }
  `,
})
export class TemplateCard {
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

  readonly template = input.required<
    EntryName & { isActive: boolean; isReviewed: boolean; attributes: Record<string, unknown> }
  >();
  readonly isStandard = input(false);
  /** The names of the Age ranges it is the default of, or empty where the page says which one. Null: it is no default. */
  readonly defaultOf = input<string | null>(null);
  /** The ages it fits. Left out where the page says them. */
  readonly ages = input<string>();
  readonly level = input(2);

  protected readonly note = computed(() => this.text('whenToUse'));
  protected readonly facts = computed(() => {
    const ages = this.ages();
    return [
      ...(ages ? [{ labelKey: 'catalog.iepTemplates.ages', text: ages }] : []),
      { labelKey: 'catalog.fields.length', text: this.text('length') },
      {
        labelKey: 'catalog.iepTemplates.extraSections',
        text: sectionsText(this.template().attributes, this.language.code(), this.t),
      },
    ];
  });

  private text(key: string): string {
    this.translations();
    return settingText(key, this.template().attributes, this.language.code(), this.t);
  }

  private readonly t: Translate = (key, params) => this.transloco.translate(key, params);
}
