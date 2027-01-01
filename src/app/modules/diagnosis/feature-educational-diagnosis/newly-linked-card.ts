import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, LocalNamePipe, WaitsDirective, TextLangDirective } from '@shared';
import { switchMap } from 'rxjs';
import {
  CatalogName,
  EducationalDiagnosis,
  NewlyLinked,
  NewlyLinkedSection,
} from '../data-access/models';
import { SectionsApi } from '../data-access/sections.api';
import { openPickSection } from '../feature-section/pick-section-dialog';
import { diagnosisErrorKey, mustReload } from '../ui/diagnosis-ui';
import { SectionStateTag } from '../ui/section-ui';

/**
 * What the medical diagnoses link to that were added since this educational diagnosis started, or for a re-diagnosis
 * since the last approval. A Supervisor chooses which sections and skill items to add: nothing is added by itself. A signed section has to be returned first, so that a signature
 * always covers what was assessed.
 */
@Component({
  selector: 'app-newly-linked-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    AppDatePipe,
    LocalNamePipe,
    SectionStateTag,
    MatButton,
    MatCheckbox,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    @let l = linked();
    <section class="card">
      <h2 class="card-title" tabindex="-1" data-after-removal="title" data-removal-list="linked">
        {{ 'diagnosis.newlyLinked.title' | transloco }}
      </h2>
      <ul>
        @for (m of l.medicalDiagnoses; track m.id) {
          <li>
            <strong
              ><bdi>{{ m.diagnosis | localName }}</bdi></strong
            >
            <span class="muted">
              · {{ 'diagnosis.newlyLinked.addedOn' | transloco }}
              <bdi>{{ m.enteredAt | appDate }}</bdi>
            </span>
          </li>
        }
      </ul>
      <p class="muted">{{ 'diagnosis.newlyLinked.hint' | transloco }}</p>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      @if (l.disciplines.length) {
        <div class="group">
          <h3>{{ 'diagnosis.newlyLinked.disciplines' | transloco }}</h3>
          @for (d of l.disciplines; track d.id) {
            <div class="discipline">
              <span class="name"
                ><bdi>{{ d | localName }}</bdi></span
              >
              <button matButton="outlined" type="button" [appWaits]="busy()" (click)="pick(d)">
                {{ 'diagnosis.newlyLinked.addSection' | transloco }}
                <span class="cdk-visually-hidden">{{ d | localName }}</span>
              </button>
            </div>
          }
        </div>
      }
      @for (s of l.sections; track s.sectionId) {
        <div class="group">
          <h3 [id]="'linked-' + s.sectionId">
            {{ 'diagnosis.newlyLinked.itemsFor' | transloco }}
            <a [routerLink]="['/diagnosis/sections', s.sectionId]"
              ><bdi>{{ s.discipline | localName }}</bdi></a
            >
            <app-section-state [state]="s.state" />
          </h3>
          @if (s.state === 'Signed') {
            <p class="alert alert-warning">{{ 'diagnosis.newlyLinked.returnFirst' | transloco }}</p>
            <ul>
              @for (i of s.items; track i.skillItemId) {
                <li>
                  <bdi>{{ i | localName }}</bdi>&ngsp;<span class="muted"
                    >· <bdi>{{ i.skillArea | localName }}</bdi></span
                  >
                </li>
              }
            </ul>
          } @else {
            <div role="group" [attr.aria-labelledby]="'linked-' + s.sectionId">
              @for (i of s.items; track i.skillItemId) {
                <div>
                  <mat-checkbox
                    [checked]="isChosen(s, i.skillItemId)"
                    [disabled]="busy()"
                    (change)="choose(s, i.skillItemId, $event.checked)"
                  >
                    <bdi>{{ i | localName }}</bdi>&ngsp;<span class="muted"
                      >· <bdi>{{ i.skillArea | localName }}</bdi></span
                    >
                  </mat-checkbox>
                </div>
              }
            </div>
            <div class="form-actions">
              @if (!chosenOf(s).length) {
                <!-- The button says it too. -->
                <span class="muted" aria-hidden="true">{{
                  'diagnosis.chooseOne' | transloco
                }}</span>
              }
              <button
                matButton="outlined"
                type="button"
                data-removes="linked"
                [notNow]="!chosenOf(s).length && 'diagnosis.chooseOne'"
                [appWaits]="busy()"
                (click)="addItems(s)"
              >
                {{ 'diagnosis.newlyLinked.addItems' | transloco }}
                <bdi dir="ltr">({{ chosenOf(s).length }})</bdi>
                <span class="cdk-visually-hidden">{{ s.discipline | localName }}</span>
              </button>
            </div>
          }
        </div>
      }
    </section>
  `,
  styles: `
    ul {
      list-style: none;
      margin: 0 0 8px;
      padding: 0;
    }
    li {
      padding-block: 4px;
      overflow-wrap: anywhere;
    }
    p {
      margin: 0 0 8px;
    }
    .group {
      margin-block-start: 16px;
      padding-block-start: 16px;
      border-block-start: 1px solid var(--color-border);
    }
    h3 {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
      margin: 0 0 8px;
      font-size: 14px;
      font-weight: 700;
    }
    .discipline {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding-block: 4px;
    }
    .name {
      flex: 1 1 12rem;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
  `,
})
export class NewlyLinkedCard {
  private readonly api = inject(SectionsApi);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);

  readonly diagnosis = input.required<EducationalDiagnosis>();
  readonly linked = input.required<NewlyLinked>();
  readonly changed = output<EducationalDiagnosis>();
  /** The page has to load the diagnosis again, and say why when there is an error. */
  readonly outdated = output<ApiError | null>();

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  /** The chosen skill items, as `sectionId/skillItemId`: one item can be linked to two sections. */
  private readonly chosen = signal<ReadonlySet<string>>(new Set());

  protected isChosen({ sectionId }: NewlyLinkedSection, skillItemId: string): boolean {
    return this.chosen().has(`${sectionId}/${skillItemId}`);
  }

  protected chosenOf(section: NewlyLinkedSection): string[] {
    return section.items.map((i) => i.skillItemId).filter((id) => this.isChosen(section, id));
  }

  protected choose({ sectionId }: NewlyLinkedSection, skillItemId: string, checked: boolean): void {
    this.chosen.update((chosen) => {
      const next = new Set(chosen);
      const key = `${sectionId}/${skillItemId}`;
      if (checked) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  /** The dialog asks who fills the section, as for any other. */
  protected pick(discipline: CatalogName): void {
    openPickSection(this.dialog, {
      diagnosis: this.diagnosis(),
      disciplineId: discipline.id,
    }).subscribe((result) => {
      if ('error' in result) {
        this.outdated.emit(result.error);
        return;
      }
      this.changed.emit(result.diagnosis);
      this.notifications.success('diagnosis.sections.pick.done');
    });
  }

  protected addItems(section: NewlyLinkedSection): void {
    const ids = this.chosenOf(section);
    if (!ids.length || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    // The section is read first because the diagnosis does not carry its version.
    this.api
      .section(section.sectionId)
      .pipe(switchMap((latest) => this.api.addItems(latest, ids)))
      .subscribe({
        next: () => {
          this.busy.set(false);
          ids.forEach((id) => this.choose(section, id, false));
          this.outdated.emit(null);
          this.notifications.success('diagnosis.newlyLinked.itemsAdded');
        },
        error: (e: ApiError) => {
          this.busy.set(false);
          if (mustReload(e)) this.outdated.emit(e);
          else this.error.set(diagnosisErrorKey(e));
        },
      });
  }
}
