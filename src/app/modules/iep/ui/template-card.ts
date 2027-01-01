import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  LocalNamePipe,
  Tag,
  listText,
  translationChanges,
  TextLangDirective,
  Sentence,
} from '@shared';
import { IepEntry, OfferedTemplate } from '../data-access/models';
import { IepNamesPipe, IepTextPipe } from './iep-ui';
import { settingText } from './setting-text';

/** The sections that a template can show or require, in the order they are read. */
const SECTIONS = ['familyRole', 'behaviourPlan', 'transitionPlan', 'consultation'] as const;

/**
 * An IEP template as a card. The whole card opens the page of the template. One that the catalog no longer offers has only
 * its name, and no page.
 */
@Component({
  selector: 'app-template-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    MatIcon,
    LocalNamePipe,
    IepNamesPipe,
    IepTextPipe,
    Tag,
    TextLangDirective,
    Sentence,
  ],
  template: `
    <article class="card">
      <h3>
        <bdi>{{ template() | localName }}</bdi>
      </h3>
      <p class="marks">
        @if (chosen()) {
          <app-tag class="chosen" tone="information">{{ 'iep.setUp.chosen' | transloco }}</app-tag>
        }
        @if (isDefault()) {
          <app-tag>{{ 'iep.setUp.default' | transloco }}</app-tag>
        } @else if (offered()?.isStandard) {
          <app-tag>{{ 'iep.setUp.standard' | transloco }}</app-tag>
        } @else if (offered() && !offered()!.fitsAgeRange) {
          <app-tag>{{ 'iep.setUp.otherAge' | transloco }}</app-tag>
        }
      </p>
      @if (offered(); as o) {
        <p class="note">
          <bdi>{{ (o.whenToUse | iepText) || ('iep.setUp.noNote' | transloco) }}</bdi>
        </p>
        <dl>
          <dt>{{ 'iep.setUp.ages' | transloco }}</dt>
          <dd class="ages">
            <app-sentence [names]="(o.ageRanges | iepNames) || ('iep.offer.allAges' | transloco)" />
          </dd>
          <dt>{{ 'iep.settings.length' | transloco }}</dt>
          <dd>{{ facts().length }}</dd>
          <dt>{{ 'iep.setUp.sections' | transloco }}</dt>
          <dd>{{ facts().sections || ('iep.setUp.noSections' | transloco) }}</dd>
        </dl>
        <a [routerLink]="[]" [queryParams]="{ template: o.id }">
          {{ 'iep.setUp.details' | transloco }}
          <span class="cdk-visually-hidden"
            ><bdi>{{ o | localName }}</bdi></span
          >
          <mat-icon svgIcon="arrow_forward" class="masara-icon-sm" />
        </a>
      } @else {
        <p class="note">{{ 'iep.setUp.noLongerOffered' | transloco }}</p>
      }
    </article>
  `,
  styles: `
    :host {
      display: block;
    }
    .card {
      position: relative;
      display: flex;
      flex-direction: column;
      block-size: 100%;
    }
    h3 {
      margin: 0;
      font-size: 17px;
      line-height: 24px;
      color: var(--color-primary-ink);
      overflow-wrap: anywhere;
    }
    .marks {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
      margin: 4px 0 0;
    }
    .note {
      margin: 8px 0 12px;
      overflow-wrap: anywhere;
    }
    dl {
      display: grid;
      grid-template-columns: 5rem minmax(0, 1fr);
      gap: 4px 12px;
      margin: auto 0 0;
      padding-block-start: 8px;
      border-block-start: 1px solid var(--color-border);
      font-size: 13px;
    }
    dt {
      color: var(--color-text-muted);
    }
    dd {
      margin: 0;
      overflow-wrap: anywhere;
    }
    a {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      margin-block-start: 12px;
      font-weight: 500;
      text-decoration: none;
    }
    /* The link covers the card, so that a tap anywhere on it opens the template. */
    a::after {
      content: '';
      position: absolute;
      inset: 0;
      border-radius: var(--radius-md);
    }
    a:focus-visible {
      outline: none;
    }
    a:focus-visible::after {
      outline: 2px solid var(--color-primary);
      outline-offset: 2px;
    }
    .card:has(a):hover {
      background: var(--color-surface-muted);
    }
    mat-icon:dir(rtl) {
      transform: scaleX(-1);
    }
  `,
})
export class TemplateCard {
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

  readonly template = input.required<IepEntry>();
  /** The same template with what the catalog says of it; null when it is no longer offered. */
  readonly offered = input.required<OfferedTemplate | null>();
  /** The IEP has it. */
  readonly chosen = input(false);
  /** A new IEP of the same Age range starts on it. */
  readonly isDefault = input(false);

  protected readonly facts = computed(() => {
    this.translations();
    const settings = this.offered()?.settings;
    if (!settings) return { length: '', sections: '' };
    const lang = this.language.code();
    const t = (key: string, params?: Record<string, unknown>) =>
      this.transloco.translate<string>(key, params);
    return {
      length: settingText('length', settings, lang, t),
      sections: listText(
        SECTIONS.filter((s) => settings[s] !== 'Hidden').map((s) => t(`iep.settings.${s}`)),
        lang,
      ),
    };
  });
}
