import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges, SectionTitle, Sentence } from '@shared';
import { Iep } from '../data-access/models';
import { ENDS_BEFORE, IepToSettle, LEFT_OUT, NEEDS_SOMEBODY } from '../data-access/next-models';
import { IepLink } from '../ui/iep-link';
import { IEP_STYLES, IepIsolatedPipe, IepTextPipe } from '../ui/iep-ui';
import { CarryObjectivesDialog } from './carry-objectives-dialog';
import { PartDialog } from './iep-dialog';
import { CARRIED_OVER_TITLE, partTitleId } from './iep-titles';
import { Place, PlaceList, placeLeader } from './place-list';

const TO_SETTLE = [...NEEDS_SOMEBODY, ...ENDS_BEFORE, 'AgeRange'];
const staysBehind = ({ kind }: IepToSettle): boolean => kind.startsWith('LeftOut');
/** The kind when there are words for it. The API can name something that this page does not know yet. */
const wordFor = (known: readonly string[], { kind }: IepToSettle): string =>
  known.includes(kind) ? kind : 'other';

/**
 * On a Draft that was prepared from another IEP, for who may change it: which one that was, what came along and needs somebody else,
 * what stayed behind, and the question which objectives go on.
 */
@Component({
  selector: 'app-carried-over-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    IepIsolatedPipe,
    IepLink,
    IepTextPipe,
    MatButton,
    PlaceList,
    SectionTitle,
    Sentence,
  ],
  template: `
    @let i = iep();
    @let from = i.preparedFrom;
    @let c = i.carriedOver;
    @if (from && c) {
      <section class="card">
        <h2
          class="card-title"
          tabindex="-1"
          [id]="titleId"
          [appSectionTitle]="'iep.carriedOver.title' | transloco"
        >
          {{ 'iep.carriedOver.title' | transloco }}
        </h2>
        <p>
          {{ 'iep.carriedOver.preparedFrom' | transloco }}
          <app-iep-link [iep]="from" />
        </p>
        <p class="muted">{{ 'iep.carriedOver.cameAlong' | transloco }}</p>
        @if (c.offersObjectives && !c.objectivesChosenAt) {
          <div class="ask">
            <h3>{{ 'iep.carriedOver.objectives.question' | transloco }}</h3>
            <p>{{ 'iep.carriedOver.objectives.why' | transloco }}</p>
            <button matButton="filled" type="button" (click)="open()">
              {{ 'iep.carriedOver.objectives.open' | transloco }}
            </button>
          </div>
        }
        @if (places().length) {
          <h3>{{ 'iep.carriedOver.settle.title' | transloco }}</h3>
          <app-place-list [places]="places()" (lead)="leadTo($event)" />
        }
        @if (leftOut().length) {
          <h3>{{ 'iep.carriedOver.leftOut.title' | transloco }}</h3>
          <ul>
            @for (part of leftOut(); track $index) {
              <li>
                <app-sentence
                  [key]="part.textKey"
                  [params]="{ name: (part.name | iepText | iepIsolated) }"
                />
              </li>
            }
          </ul>
        }
        @if (c.offersObjectives && c.objectivesChosenAt) {
          <button class="more" matButton type="button" (click)="open()">
            {{ 'iep.carriedOver.objectives.more' | transloco }}
          </button>
        }
      </section>
    }
  `,
  styles: [
    IEP_STYLES,
    `
      p {
        margin: 0 0 8px;
      }
      h3 {
        margin-block-start: 16px;
      }
      ul {
        display: grid;
        gap: 4px;
        margin: 0;
        padding-inline-start: 24px;
        overflow-wrap: anywhere;
      }
      .ask {
        margin-block: 16px;
        padding-block: 16px;
        border-block: 1px solid var(--color-border);
      }
      .ask:last-child {
        margin-block-end: 0;
        padding-block-end: 0;
        border-block-end: 0;
      }
      .ask h3 {
        margin-block-start: 0;
      }
      .more {
        margin-block-start: 12px;
      }
    `,
  ],
})
export class CarriedOverCard implements HasUnsavedChanges {
  protected readonly leadTo = placeLeader();
  private readonly dialog = new PartDialog<CarryObjectivesDialog, null, boolean>(
    CarryObjectivesDialog,
  );

  readonly iep = input.required<Iep>();

  protected readonly titleId = CARRIED_OVER_TITLE;
  private readonly named = computed(() => this.iep().carriedOver?.toSettle ?? []);
  protected readonly places = computed(() =>
    this.named()
      .filter((s) => !staysBehind(s))
      .map((s): Place => {
        const isAge = s.kind === 'AgeRange';
        return {
          id: s.id && partTitleId(s.id),
          // The Age range is chosen on a screen of its own.
          route: isAge ? ['/iep/ieps', this.iep().id, 'set-up'] : undefined,
          textKey: `iep.carriedOver.settle.${wordFor(TO_SETTLE, s)}`,
          name: s.name,
        };
      }),
  );
  protected readonly leftOut = computed(() =>
    this.named()
      .filter(staysBehind)
      .map((s) => ({
        textKey: `iep.carriedOver.leftOut.${wordFor(LEFT_OUT, s)}`,
        name: s.name,
      })),
  );

  hasUnsavedChanges(): boolean {
    return this.dialog.hasUnsavedChanges();
  }

  protected open(): void {
    // The button that asked is gone after the first answer.
    this.dialog.open(null, (saved) => {
      if (saved) this.leadTo(CARRIED_OVER_TITLE);
    });
  }
}
