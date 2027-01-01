import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormArray, ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  DateField,
  FormField,
  LoadFailed,
  LocalNamePipe,
  focusAfterRemoval,
  TextLangDirective,
} from '@shared';
import { of, switchMap } from 'rxjs';
import { CatalogName } from '../data-access/models';
import { SCORES_MAX, SectionDetails } from '../data-access/section-models';
import { SectionsApi } from '../data-access/sections.api';
import { ToolForm, scoreForm, toolForm } from './section-form';

/** The tools applied in a section, each with its date and named scores. Read only without a form. */
@Component({
  selector: 'app-section-tools',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    AppDatePipe,
    LocalNamePipe,
    DateField,
    FormField,
    LoadFailed,
    MatFormField,
    MatInput,
    MatSelect,
    MatOption,
    MatButton,
    MatIcon,
    TextLangDirective,
  ],
  template: `
    <section class="card">
      <h2 class="card-title">{{ 'diagnosis.sections.tools.title' | transloco }}</h2>
      @if (form(); as tools) {
        @if (failed()) {
          <app-load-failed (retry)="load()" />
        }
        @for (tool of tools.controls; track tool; let t = $index) {
          <div class="tool" [formGroup]="tool">
            <div class="form-grid">
              <app-form-field
                [label]="'diagnosis.sections.tools.tool' | transloco"
                [for]="'tool-' + t"
                [required]="true"
                [control]="tool.controls.toolId"
              >
                <mat-form-field>
                  <mat-select
                    formControlName="toolId"
                    [id]="'tool-' + t"
                    [aria-labelledby]="'tool-' + t + '-label'"
                  >
                    @for (o of options(); track o.id) {
                      <mat-option [value]="o.id"
                        ><bdi>{{ o | localName }}</bdi></mat-option
                      >
                    }
                  </mat-select>
                </mat-form-field>
              </app-form-field>
              <app-form-field
                [label]="'diagnosis.sections.tools.appliedOn' | transloco"
                [for]="'tool-date-' + t"
                [required]="true"
                [control]="tool.controls.appliedOn"
              >
                <app-date-field formControlName="appliedOn" [inputId]="'tool-date-' + t" />
              </app-form-field>
            </div>
            @for (score of tool.controls.scores.controls; track score; let s = $index) {
              <div class="score" [formGroup]="score">
                <app-form-field
                  [label]="'diagnosis.sections.tools.scoreName' | transloco"
                  [for]="'score-name-' + t + '-' + s"
                  [required]="true"
                  [control]="score.controls.name"
                >
                  <mat-form-field>
                    <input
                      matInput
                      dir="auto"
                      formControlName="name"
                      [id]="'score-name-' + t + '-' + s"
                    />
                  </mat-form-field>
                </app-form-field>
                <app-form-field
                  [label]="'diagnosis.sections.tools.scoreValue' | transloco"
                  [for]="'score-value-' + t + '-' + s"
                  [required]="true"
                  [control]="score.controls.value"
                >
                  <mat-form-field>
                    <input
                      matInput
                      dir="auto"
                      formControlName="value"
                      [id]="'score-value-' + t + '-' + s"
                    />
                  </mat-form-field>
                </app-form-field>
                @if (tool.controls.scores.length > 1) {
                  <button
                    matButton
                    type="button"
                    [attr.data-removes]="'scores-' + t"
                    (click)="remove(tool.controls.scores, s)"
                  >
                    {{ 'diagnosis.sections.tools.removeScore' | transloco }}
                    <span class="cdk-visually-hidden">{{ score.value.name }}</span>
                  </button>
                }
              </div>
            }
            <div class="actions">
              @if (tool.controls.scores.length < scoresMax) {
                <button
                  matButton
                  type="button"
                  data-after-removal="add"
                  [attr.data-removal-list]="'scores-' + t"
                  (click)="addScore(tool)"
                >
                  <mat-icon svgIcon="add" /> {{ 'diagnosis.sections.tools.addScore' | transloco }}
                </button>
              }
              <button matButton type="button" data-removes (click)="remove(tools, t)">
                {{ 'diagnosis.sections.tools.removeTool' | transloco }}
                <span class="cdk-visually-hidden">{{ t + 1 }}</span>
              </button>
            </div>
          </div>
        } @empty {
          <p class="muted">{{ 'diagnosis.sections.tools.empty' | transloco }}</p>
        }
        <button matButton="outlined" type="button" data-after-removal="add" (click)="add(tools)">
          <mat-icon svgIcon="add" /> {{ 'diagnosis.sections.tools.addTool' | transloco }}
        </button>
      } @else {
        @for (tool of section().tools; track $index) {
          <div class="tool">
            <strong
              ><bdi>{{ tool.tool | localName }}</bdi></strong
            >
            ·
            <bdi>{{ tool.appliedOn | appDate }}</bdi>
            <dl>
              @for (score of tool.scores; track $index) {
                <dt dir="auto">
                  <bdi>{{ score.name }}</bdi>
                </dt>
                <dd>
                  <bdi>{{ score.value }}</bdi>
                </dd>
              }
            </dl>
          </div>
        } @empty {
          <p class="muted">{{ 'diagnosis.sections.tools.empty' | transloco }}</p>
        }
      }
    </section>
  `,
  styles: `
    .tool {
      margin-block-end: 16px;
      padding-block-end: 16px;
      border-block-end: 1px solid var(--color-border);
    }
    .score {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
      align-items: end;
      gap: 8px 16px;
      margin-block-start: 12px;
    }
    .score mat-form-field {
      inline-size: 100%;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-block-start: 8px;
    }
    dl {
      display: grid;
      grid-template-columns: minmax(8rem, 11rem) 1fr;
      gap: 4px 12px;
      margin: 8px 0 0;
    }
    dt {
      color: var(--color-text-secondary);
      overflow-wrap: anywhere;
    }
    dd {
      margin: 0;
      overflow-wrap: anywhere;
    }
    @media (max-width: 600px) {
      .score {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class SectionTools {
  private readonly api = inject(SectionsApi);

  readonly section = input.required<SectionDetails>();
  /** Null for a reader. */
  readonly form = input.required<FormArray<ToolForm> | null>();
  /** Today in the school's time zone, as `yyyy-MM-dd`. */
  readonly today = input.required<() => string>();

  protected readonly scoresMax = SCORES_MAX;
  protected readonly failed = signal(false);
  private readonly offered = signal<CatalogName[]>([]);
  /** What the catalog offers now, and what is recorded already: the catalog may have stopped offering that. */
  protected readonly options = computed(() => {
    const offered = this.offered();
    const known = new Set(offered.map((o) => o.id));
    const recorded = new Map(
      this.section()
        .tools.filter((t) => !known.has(t.tool.id))
        .map((t) => [t.tool.id, t.tool]),
    );
    return [...offered, ...recorded.values()];
  });
  private readonly toAsk = computed(() => (this.section().canFill ? this.section().id : null));

  constructor() {
    const changes = toObservable(this.form).pipe(
      switchMap((form) => form?.valueChanges ?? of(null)),
    );
    focusAfterRemoval(toSignal(changes));
    effect(() => {
      if (this.toAsk()) untracked(() => this.load());
    });
  }

  protected load(): void {
    const id = this.section().id;
    this.failed.set(false);
    this.api.toolOptions(id).subscribe({
      next: (options) => {
        if (id === this.section().id) this.offered.set(options);
      },
      error: () => this.failed.set(true),
    });
  }

  protected add(tools: FormArray<ToolForm>): void {
    tools.push(toolForm(this.today()));
    tools.markAsDirty();
  }

  protected addScore(tool: ToolForm): void {
    tool.controls.scores.push(scoreForm());
    tool.controls.scores.markAsDirty();
  }

  protected remove(list: Pick<FormArray, 'removeAt' | 'markAsDirty'>, index: number): void {
    list.removeAt(index);
    list.markAsDirty();
  }
}
