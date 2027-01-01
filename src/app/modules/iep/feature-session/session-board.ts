import { ChangeDetectionStrategy, Component, ElementRef, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Tag, Sentence } from '@shared';
import { RecordEditing } from '../data-access/record-editing';
import { isOver } from '../data-access/session-values';
import { IepPersonPipe } from '../ui/iep-ui';
import { ResultText } from '../ui/result-text';
import { ObjectiveCard } from './objective-card';
import { ObjectiveWording } from './objective-wording';
import { RefusedResultText } from './refused-result';

/** The live board: a card for each objective that the person records, and apart from them those that are only read. */
@Component({
  selector: 'app-session-board',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IepPersonPipe,
    ObjectiveCard,
    ObjectiveWording,
    RefusedResultText,
    ResultText,
    Tag,
    TranslocoPipe,
    Sentence,
  ],
  template: `
    <h3 class="cdk-visually-hidden">{{ 'iep.record.board' | transloco }}</h3>
    <div class="cards">
      @for (o of recorded(); track o.objectiveId) {
        <app-objective-card class="card" [objective]="o" />
      } @empty {
        <p class="card">{{ 'iep.record.nothingToRecord' | transloco }}</p>
      }
    </div>
    @for (part of toRead(); track part.key) {
      @if (part.objectives.length) {
        <h3>{{ 'iep.record.' + part.key | transloco }}</h3>
        <div class="cards">
          @for (o of part.objectives; track o.objectiveId) {
            <div class="card to-read">
              @if (part.key === 'noLongerRecorded') {
                <app-tag>{{ 'iep.record.states.' + o.status | transloco }}</app-tag>
              }
              <app-objective-wording [objective]="o" />
              <app-refused-result [objectiveId]="o.objectiveId" />
              @if (o.notRecordedBecause === 'BeforeCheck' && !refused().has(o.objectiveId)) {
                <p>{{ 'iep.errors.session_results.before_check' | transloco }}</p>
              }
              @if (o.notRecordedBecause === 'NoResponsible') {
                <p>{{ 'iep.record.noResponsible' | transloco }}</p>
              } @else if (part.key === 'others') {
                <p class="muted">
                  <app-sentence
                    key="iep.record.responsible"
                    [params]="{ name: (o.responsible | iepPerson) }"
                  />
                </p>
              }
              <app-result-text [value]="results()[o.objectiveId]" [objective]="o" />
            </div>
          }
        </div>
      }
    }
  `,
  styles: `
    h3 {
      margin: 16px 0 8px;
      font-size: 17px;
      font-weight: 700;
      color: var(--color-primary-ink);
    }
    .cards {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr));
      align-items: start;
      gap: 12px;
    }
    .card {
      margin: 0;
    }
    p {
      margin: 0;
    }
    .to-read {
      display: grid;
      justify-items: start;
      gap: 8px;
    }
  `,
})
export class SessionBoard {
  private readonly store = inject(RecordEditing);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly refused = this.store.refused;
  protected readonly results = computed(() => this.store.record().results);
  protected readonly recorded = computed(() => this.store.board().filter((o) => o.canRecord));
  protected readonly toRead = computed(() => {
    const rest = this.store.board().filter((o) => !o.canRecord);
    return [
      { key: 'others', objectives: rest.filter((o) => !isOver(o)) },
      { key: 'noLongerRecorded', objectives: rest.filter(isOver) },
    ];
  });

  /** On the first objective: the title of the board is only for who does not see it. */
  focus(): void {
    this.host.nativeElement.querySelector<HTMLElement>('h4')?.focus();
  }
}
