import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, HasUnsavedChanges, Tag, WaitsDirective, TextLangDirective } from '@shared';
import { NOTE_MAX } from '../data-access/models';
import { ProgressReport, ReportDecision } from '../data-access/report-models';
import { ReportStore, TypedText } from '../data-access/report.store';
import { ReportsApi } from '../data-access/reports.api';
import { FormInPlace } from '../feature-iep/form-in-place';
import { WrittenField } from '../feature-iep/section-form';
import { IepPersonPipe } from '../ui/iep-ui';

/** One text of a report: the message to the guardians, a comment on an objective, or an internal note. Each is saved by itself. */
@Component({
  selector: 'app-report-text',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDatePipe,
    IepPersonPipe,
    MatButton,
    Tag,
    TranslocoPipe,
    WrittenField,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    @let title = 'iep.report.' + kind() + '.title' | transloco;
    @if (edits()) {
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      <form class="form" (submit)="$event.preventDefault(); save()" novalidate>
        <app-written-field
          [label]="title"
          [inputId]="inputId()"
          [control]="control"
          [max]="max"
          [rows]="kind() === 'message' ? 5 : 3"
          [hintKey]="'iep.report.' + kind() + '.hint'"
        />
        @if (isOutdated()) {
          <div class="theirs">
            @if (text(); as saved) {
              <p class="label">{{ 'iep.report.savedMeanwhile' | transloco }}</p>
              <p class="text">
                <bdi>{{ saved }}</bdi>
              </p>
            } @else {
              <p class="label">{{ 'iep.report.removedMeanwhile' | transloco }}</p>
            }
          </div>
        }
        <div class="form-actions">
          @if (!isAlwaysOpen()) {
            <button matButton type="button" [appWaits]="store.busy()" (click)="close()">
              {{ 'common.cancel' | transloco }}
            </button>
          }
          <button matButton="filled" type="submit" [appWaits]="store.busy()">
            {{ 'common.save' | transloco }}
            <span class="cdk-visually-hidden">{{ title }} {{ about() }}</span>
          </button>
        </div>
      </form>
    } @else if (text(); as written) {
      <!-- The message has the title of its card. -->
      @if (kind() === 'note') {
        <app-tag>{{ title }}</app-tag>
      } @else if (kind() === 'comment') {
        <p class="label">{{ title }}</p>
      }
      <p #place class="text" tabindex="-1">
        <bdi>{{ written }}</bdi>
      </p>
      @if (by(); as b) {
        <p class="muted">
          <bdi>{{ b.by | iepPerson }}</bdi> · <bdi>{{ b.at | appDate: 'datetime' }}</bdi>
        </p>
      }
      @if (canEdit()) {
        <button matButton="outlined" type="button" (click)="form.open('edit')">
          {{ 'iep.edit' | transloco }}
          <span class="cdk-visually-hidden">{{ title }} {{ about() }}</span>
        </button>
      }
    } @else if (canEdit()) {
      <button #place matButton="outlined" type="button" (click)="form.open('edit')">
        {{ 'iep.report.' + kind() + '.add' | transloco }}
        <span class="cdk-visually-hidden">{{ about() }}</span>
      </button>
    } @else if (kind() === 'message') {
      <p class="muted">{{ 'iep.report.message.empty' | transloco }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    p {
      margin: 0;
    }
    .label {
      font-size: 13px;
      font-weight: 500;
      color: var(--color-text-secondary);
    }
    .text {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .muted {
      font-size: 13px;
    }
    .theirs {
      margin-block: 12px;
    }
    .text ~ button {
      margin-block-start: 8px;
    }
  `,
})
export class ReportText implements HasUnsavedChanges {
  private readonly api = inject(ReportsApi);
  protected readonly store = inject(ReportStore);

  readonly kind = input.required<'message' | 'comment' | 'note'>();
  readonly text = input.required<string | null>();
  readonly canEdit = input.required<boolean>();
  /** Of a comment and a note. */
  readonly objectiveId = input('');
  /** The objective by name, for who hears the buttons and does not see where they stand. */
  readonly about = input('');
  /** Who wrote it, where that is told. */
  readonly by = input<ReportDecision | null>(null);

  protected readonly max = NOTE_MAX;
  private readonly place = viewChild<string, ElementRef<HTMLElement>>('place', {
    read: ElementRef,
  });
  protected readonly form = new FormInPlace<'edit'>(() => this.place()?.nativeElement.focus());
  /** The report needs a message, so its field stands open until there is one. */
  protected readonly isAlwaysOpen = computed(() => this.kind() === 'message' && !this.text());
  /** What was saved when the person began to type. */
  private readonly base = signal('');
  private readonly typed = signal('');
  /** The person typed something else. Its field stays open then, whatever the report brings. */
  private readonly isTyped = computed(() => this.typed() !== this.base());
  /** Somebody else saved another text since. */
  protected readonly isOutdated = computed(
    () => this.isTyped() && (this.text() ?? '') !== this.base(),
  );
  protected readonly edits = computed(
    () => this.canEdit() && (this.isAlwaysOpen() || !!this.form.opened() || this.isTyped()),
  );
  protected readonly inputId = computed(() => `report-${this.kind()}-${this.objectiveId()}`);
  protected readonly error = signal<string | null>(null);
  protected readonly control = new FormControl('', {
    nonNullable: true,
    validators: Validators.maxLength(NOTE_MAX),
  });

  constructor() {
    this.control.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((value) => this.typed.set(value.trim()));
    effect(() => {
      const text = this.text() ?? '';
      untracked(() => {
        // What was typed and not saved stays, unless it is what is saved now.
        if (this.isTyped() && this.typed() !== text) return;
        if (this.isTyped()) this.error.set(null);
        this.show(text);
      });
    });
  }

  hasUnsavedChanges(): boolean {
    // A page that opens on the letter asks before the inputs are there. Nothing is typed then.
    return this.isTyped() && this.edits() && this.typed() !== (this.text() ?? '');
  }

  /** What is typed here and not saved. */
  unsaved(): TypedText | null {
    if (!this.hasUnsavedChanges()) return null;
    return {
      titleKey: `iep.report.${this.kind()}.title`,
      about: this.about(),
      text: this.typed(),
      stillShown: (report) => this.mayStill(report),
    };
  }

  focus(): void {
    this.form.open('edit');
  }

  protected save(): void {
    this.control.markAsTouched();
    if (this.control.invalid) return;
    if (!this.hasUnsavedChanges()) {
      this.close();
      return;
    }
    this.error.set(null);
    const text = this.typed();
    this.store.save((report) => this.send(report, text), {
      done: () => {
        if (this.typed() === text) return this.close();
        // The person went on typing.
        this.base.set(text);
      },
      refused: (key) => this.error.set(key),
      stillShown: (report) => this.mayStill(report),
      saidKey: 'iep.report.saved',
    });
  }

  /** Shows the text as it is saved. */
  protected close(): void {
    this.show(this.text() ?? '');
    this.error.set(null);
    this.form.close();
  }

  private show(text: string): void {
    this.base.set(text.trim());
    this.control.reset(text);
  }

  private send(report: ProgressReport, text: string) {
    const kind = this.kind();
    return kind === 'message'
      ? this.api.writeMessage(report, text)
      : this.api.writeOn(report, this.objectiveId(), kind, text);
  }

  private mayStill(report: ProgressReport): boolean {
    if (this.kind() === 'message') return report.canEdit;
    const objective = report.objectives.find((o) => o.objectiveId === this.objectiveId());
    return !!objective && (this.kind() === 'note' ? objective.canNote : report.canEdit);
  }
}
