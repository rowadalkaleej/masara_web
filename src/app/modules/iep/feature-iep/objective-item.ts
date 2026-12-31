import {
  ChangeDetectionStrategy,
  Component,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { LanguageService, objectiveFragment } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ConfirmService, HasUnsavedChanges, localText, WaitsDirective } from '@shared';
import { Observable } from 'rxjs';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { Iep, IepCareTeamMember, IepObjective, ReviewFlag } from '../data-access/models';
import { objectiveOf, sectionsWith } from '../ui/free-points';
import { IepTextPipe } from '../ui/iep-ui';
import { ObjectiveView } from '../ui/objective-view';
import { FormInPlace } from './form-in-place';
import { IEP_DIALOG } from './iep-dialog';
import { ACTION_RIGHTS, ObjectiveAction, ObjectiveActionForm } from './objective-action-form';
import { ObjectiveChartDialog, ObjectiveChartOf } from './objective-chart-dialog';
import { ObjectiveForm } from './objective-form';
import { FlagAction, ReviewFlagForm, ReviewFlagView } from './review-flag';
import { RewordForm } from './reword-form';

const REASON_NEEDED = 'iep.errors.objectives.mastery_reason_needed';

type FormKind = 'edit' | 'wording' | 'answer' | 'dismiss' | ObjectiveAction;

const RIGHTS = {
  edit: 'canEditTarget',
  wording: 'canEditWording',
  answer: 'canEdit',
  dismiss: 'canEdit',
  ...ACTION_RIGHTS,
} as const;

/** The forms of an objective, by the text of their button. Approving, and taking it off, need no form. */
const BUTTONS: readonly { form: FormKind; key: string }[] = [
  { form: 'reject', key: 'iep.actions.reject.open' },
  { form: 'edit', key: 'iep.edit' },
  { form: 'wording', key: 'iep.ownText.reword' },
  { form: 'responsible', key: 'iep.actions.responsible.open' },
  { form: 'baseline', key: 'iep.actions.baseline.open' },
  { form: 'master', key: 'iep.actions.master.open' },
  { form: 'stop', key: 'iep.actions.stop.open' },
];

/** An objective of the IEP, with what the API lets the caller do with it. Each of these is done where it stands. */
@Component({
  selector: 'app-objective-item',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    IepTextPipe,
    MatButton,
    ObjectiveActionForm,
    ObjectiveForm,
    ObjectiveView,
    ReviewFlagForm,
    ReviewFlagView,
    RewordForm,
    WaitsDirective,
  ],
  template: `
    @let o = objective();
    @let shown = form();
    <app-objective-view
      [objective]="o"
      [members]="members()"
      [brief]="shown === 'edit' || shown === 'wording'"
    >
      @if (o.progress?.hasResults) {
        <button class="chart" matButton="outlined" type="button" (click)="showChart()">
          {{ 'iep.chart.open' | transloco }}
          <span class="cdk-visually-hidden">{{ o.performance | iepText }}</span>
        </button>
      }
      @for (f of o.reviewFlags; track f.id) {
        <app-review-flag
          [flag]="f"
          [objective]="o"
          [canAct]="o.canEdit && !shown"
          (act)="actOn(f, $event)"
        />
      }
    </app-objective-view>
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    @if (shown) {
      <div class="form">
        @switch (shown) {
          @case ('edit') {
            <app-objective-form [objective]="o" [answers]="flagId()" (closed)="close()" />
          }
          @case ('wording') {
            <app-reword-form [objective]="o" (closed)="close()" />
          }
          @case ('answer') {
            <app-review-flag-form
              action="answer"
              [objective]="o"
              [flag]="flag()!"
              (closed)="close()"
            />
          }
          @case ('dismiss') {
            <app-review-flag-form
              action="dismiss"
              [objective]="o"
              [flag]="flag()!"
              (closed)="close()"
            />
          }
          @default {
            <app-objective-action-form
              [objective]="o"
              [action]="shown"
              [members]="members()"
              [askedBy]="reasonNeeded()"
              (closed)="close()"
            />
          }
        }
      </div>
    } @else if (buttons().length || confirmsRule() || o.canDecide || o.canReopen || o.canRemove) {
      <div class="actions">
        @if (o.canDecide) {
          <button matButton="filled" type="button" [appWaits]="store.busy()" (click)="approve()">
            {{ 'iep.ownText.approve' | transloco }}
            <span class="cdk-visually-hidden">{{ o.performance | iepText }}</span>
          </button>
        }
        @if (confirmsRule()) {
          <button matButton="filled" type="button" [appWaits]="store.busy()" (click)="master()">
            {{ 'iep.actions.confirm.open' | transloco }}
            <span class="cdk-visually-hidden">{{ o.performance | iepText }}</span>
          </button>
        }
        @for (b of buttons(); track b.form) {
          <button matButton="outlined" type="button" (click)="open(b.form)">
            {{ b.key | transloco }}
            <span class="cdk-visually-hidden">{{ o.performance | iepText }}</span>
          </button>
        }
        @if (o.canReopen) {
          <button matButton="outlined" type="button" [appWaits]="store.busy()" (click)="reopen()">
            {{ 'iep.actions.reopen.open' | transloco }}
            <span class="cdk-visually-hidden">{{ o.performance | iepText }}</span>
          </button>
        }
        @if (o.canRemove) {
          <button matButton="outlined" type="button" [appWaits]="store.busy()" (click)="remove()">
            {{ (o.isPending ? 'iep.ownText.withdraw' : 'common.remove') | transloco }}
            <span class="cdk-visually-hidden">{{ o.performance | iepText }}</span>
          </button>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      padding-block: 12px;
    }
    :host + :host {
      border-block-start: 1px solid var(--color-border);
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-block-start: 12px;
    }
    .chart {
      margin-block-end: 12px;
    }
    .form,
    .alert {
      margin-block-start: 12px;
    }
  `,
})
export class ObjectiveItem implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly confirm = inject(ConfirmService);
  private readonly dialog = inject(MatDialog);
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  protected readonly store = inject(IepStore);

  readonly objective = input.required<IepObjective>();
  /** The care team. */
  readonly members = input.required<readonly IepCareTeamMember[]>();

  private readonly view = viewChild.required(ObjectiveView);
  private readonly values = viewChild(ObjectiveForm);
  private readonly wording = viewChild(RewordForm);
  private readonly action = viewChild(ObjectiveActionForm);
  private readonly note = viewChild(ReviewFlagForm);

  protected readonly error = signal<string | null>(null);
  /** Set when a mastery was confirmed and a session had changed the status meanwhile: now it needs a reason. */
  protected readonly reasonNeeded = signal<string | null>(null);
  private readonly place = new FormInPlace<FormKind>(() => this.view().focus());
  protected readonly flagId = signal<string | null>(null);
  /** The review flag that the open form is about, while it is there. */
  protected readonly flag = computed(
    () => this.objective().reviewFlags.find((f) => f.id === this.flagId()) ?? null,
  );
  /** The open form, while the API still lets the caller send it. */
  protected readonly form = computed(() => {
    const form = this.place.opened();
    if ((form === 'answer' || form === 'dismiss') && !this.flag()) return null;
    return form && this.objective()[RIGHTS[form]] ? form : null;
  });
  protected readonly buttons = computed(() => {
    const objective = this.objective();
    return BUTTONS.filter(
      ({ form }) => objective[RIGHTS[form]] && !(form === 'master' && this.confirmsRule()),
    );
  });
  /** The rule is met, so its mastery needs no reason. */
  protected readonly confirmsRule = computed(
    () => this.objective().canMaster && this.objective().status === 'RuleMet',
  );

  constructor() {
    // A link that names this objective: the page is long.
    afterNextRender(() => {
      const { fragment } = this.router.parseUrl(this.router.url);
      if (fragment === objectiveFragment(this.objective().id)) this.view().lead();
    });
  }

  hasUnsavedChanges(): boolean {
    return [this.values(), this.wording(), this.action(), this.note()].some((f) =>
      f?.hasUnsavedChanges(),
    );
  }

  protected actOn(flag: ReviewFlag, action: FlagAction): void {
    this.open(action === 'change' ? 'edit' : action, flag.id);
  }

  /** @param flagId The review flag that the form is about. */
  protected open(form: FormKind, flagId: string | null = null): void {
    this.flagId.set(flagId);
    this.error.set(null);
    this.reasonNeeded.set(null);
    this.place.open(form);
  }

  protected showChart(): void {
    const { id: iepId } = this.store.iep()!;
    this.dialog.open<ObjectiveChartDialog, ObjectiveChartOf>(ObjectiveChartDialog, {
      ...IEP_DIALOG,
      data: { iepId, objective: this.objective() },
    });
  }

  protected close(): void {
    this.place.close();
  }

  protected async master(): Promise<void> {
    if (!(await this.ask('iep.actions.confirm', 'iep.actions.confirm.open'))) return;
    const { id } = this.objective();
    this.error.set(null);
    this.reasonNeeded.set(null);
    this.store.save((iep) => this.api.masterObjective(iep, id, null), {
      done: () => this.view().focus(),
      refused: (key) => {
        if (key !== REASON_NEEDED) return this.error.set(key);
        this.open('master');
        this.reasonNeeded.set(key);
      },
      stillShown: (iep) => {
        const objective = objectiveOf(iep, id);
        return this.reasonNeeded() ? !!objective?.canMaster : !!objective;
      },
    });
  }

  protected async reopen(): Promise<void> {
    if (!(await this.ask('iep.actions.reopen', 'iep.actions.reopen.open'))) return;
    this.send(
      (iep, id) => this.api.reopenObjective(iep, id),
      () => this.view().focus(),
    );
  }

  protected async approve(): Promise<void> {
    if (!(await this.ask('iep.ownText.approval', 'iep.ownText.approve'))) return;
    this.send((iep, id) => this.api.approveObjective(iep, id));
  }

  protected async remove(): Promise<void> {
    const sure = this.objective().isPending
      ? this.ask('iep.ownText.withdrawal', 'iep.ownText.withdraw', true, this.alsoLeaves())
      : this.ask('iep.actions.remove', 'common.remove', true, this.alsoLeaves());
    if (await sure) this.send((iep, id) => this.api.removeObjective(iep, id));
  }

  /** A sentence of its own about the optional sections that the objective is in. */
  private alsoLeaves(): { also: string } {
    const iep = this.store.iep();
    const sections = iep && sectionsWith(iep, this.objective().id);
    const also = sections && this.transloco.translate(`iep.actions.remove.also.${sections}`);
    return { also: also ? ` ${also}` : '' };
  }

  private ask(textKey: string, acceptKey: string, danger = false, more = {}): Promise<boolean> {
    return this.confirm.ask({
      titleKey: `${textKey}.title`,
      messageKey: `${textKey}.message`,
      params: { name: localText(this.language.code(), this.objective().performance), ...more },
      acceptKey,
      danger,
    });
  }

  private send(change: (iep: Iep, id: string) => Observable<Iep>, done?: () => void): void {
    const { id } = this.objective();
    this.error.set(null);
    this.store.save((iep) => change(iep, id), {
      done,
      refused: (key) => this.error.set(key),
      stillShown: (iep) => !!objectiveOf(iep, id),
    });
  }
}
