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
import { MatButton } from '@angular/material/button';
import { Router } from '@angular/router';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  BarAction,
  HasUnsavedChanges,
  LoadFailed,
  Loaded,
  LocalNamePipe,
  PageHeader,
  Tag,
  TitleActions,
  localName,
  ageInWords,
  translationChanges,
  StudentAbovePipe,
  Skeleton,
  WaitsDirective,
  focusAfterRemoval,
} from '@shared';
import { map } from 'rxjs';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import {
  Iep,
  IepEntry,
  OfferedAgeRange,
  OfferedTemplate,
  SetUpOptions,
} from '../data-access/models';
import { NewDrafts } from '../data-access/new-drafts';
import { EndActions } from '../feature-iep/end-actions';
import { PrepareNext } from '../feature-iep/prepare-next';
import { DraftRefusalAlert } from '../ui/draft-refusal';
import { IepStudentLinePipe, IepStudentNamePipe } from '../ui/iep-ui';
import { TemplateCard } from '../ui/template-card';
import { TemplatePage } from './template-page';

/** A template on the screen. It is not `offered` when the IEP has one that is no longer active in the catalog. */
interface Card {
  template: IepEntry;
  offered: OfferedTemplate | null;
}

/**
 * The first screen of a new Draft IEP, and later the place to change its Age range and template: the student's age, the
 * Age range, and the templates that fit it as cards. Another Age range leaves the template as it is and asks whether to
 * switch too. A new IEP cannot be started until that is answered.
 *
 * The page of a template is a part of this one, and not a route of its own: the question must outlive a look at a template.
 */
@Component({
  selector: 'app-iep-set-up',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    PageHeader,
    StudentAbovePipe,
    IepStudentNamePipe,
    DraftRefusalAlert,
    LoadFailed,
    LocalNamePipe,
    IepStudentLinePipe,
    PrepareNext,
    TemplateCard,
    TemplatePage,
    Tag,
    MatButton,
    Skeleton,
    TitleActions,
    WaitsDirective,
  ],
  providers: [EndActions],
  template: `
    @let i = iep();
    @if (opened(); as o) {
      <app-template-page
        [template]="o"
        [student]="i.student"
        [chosen]="o.id === i.template.id"
        [busy]="store.busy()"
        [error]="error()"
        (use)="useTemplate(o.id)"
      />
    } @else {
      <app-page-header
        [title]="(isNew() ? 'iep.setUp.title' : 'iep.setUp.changeTitle') | transloco"
        [subtitle]="i.student | iepStudentLine"
        [above]="
          i.student.id
            | studentAbove
              : (i.student | iepStudentName)
              : [
                  { labelKey: 'iep.list.title', link: ['/iep/students', i.student.id] },
                  { labelKey: 'iep.title', link: ['/iep/ieps', i.id] },
                ]
        "
      >
        <app-title-actions
          actions
          [inBar]="actions()"
          [inMenu]="isNew() ? end.actions() : []"
          [inMenuLabelKey]="end.menuKey()"
        />
      </app-page-header>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      <app-draft-refusal [refusal]="drafts.refusal()" />
      <section class="card">
        <div class="age">
          <span>
            {{ 'iep.age' | transloco }}: <strong>{{ age() }}</strong>
          </span>
          <span>
            {{ 'iep.ageRange' | transloco }}:
            <strong>{{
              i.ageRange ? (i.ageRange | localName) : ('iep.setUp.noRange' | transloco)
            }}</strong>
          </span>
          @if (i.ageRange?.isChosen) {
            <app-tag>{{ 'iep.ageRangeChosen' | transloco }}</app-tag>
          }
          <button
            matButton="outlined"
            type="button"
            data-after-removal="add"
            data-removal-list="ranges"
            [attr.aria-expanded]="choosing()"
            [disabled]="offered.failed()"
            [appWaits]="offered.loading() || store.busy()"
            (click)="choosing.set(!choosing())"
          >
            {{ rangeButton() | transloco }}
          </button>
        </div>
        @if (choosing()) {
          <div class="ranges" role="group" [attr.aria-label]="'iep.ageRange' | transloco">
            @for (r of offered.value()?.ageRanges; track r.id) {
              <button
                [matButton]="r.id === i.ageRange?.id ? 'filled' : 'outlined'"
                type="button"
                data-removes="ranges"
                [attr.aria-pressed]="r.id === i.ageRange?.id"
                (click)="chooseRange(r)"
              >
                {{ r | localName }}
                @if (r.holdsAge) {
                  ({{ 'iep.setUp.holdsAge' | transloco }})
                }
              </button>
            } @empty {
              <p class="muted">{{ 'iep.setUp.noRanges' | transloco }}</p>
            }
          </div>
        }
      </section>

      <div aria-live="polite">
        @if (question(); as other) {
          <section class="card question" role="group" aria-labelledby="template-question">
            <h2 class="card-title" id="template-question">
              {{ 'iep.setUp.question.title' | transloco }}
            </h2>
            <p>
              {{
                'iep.setUp.question.text'
                  | transloco: { other: nameOf(other), chosen: nameOf(i.template) }
              }}
            </p>
            <p class="muted">{{ 'iep.setUp.question.byHand' | transloco }}</p>
            <div class="answers">
              <button
                matButton="filled"
                type="button"
                [appWaits]="store.busy()"
                data-removes
                (click)="useTemplate(other.id)"
              >
                {{ 'iep.setUp.question.yes' | transloco: { name: nameOf(other) } }}
              </button>
              <button
                matButton="outlined"
                type="button"
                [appWaits]="store.busy()"
                data-removes
                (click)="question.set(null)"
              >
                {{ 'iep.setUp.question.no' | transloco: { name: nameOf(i.template) } }}
              </button>
            </div>
          </section>
        }
      </div>

      <h2 class="heading">{{ 'iep.template' | transloco }}</h2>
      @if (!i.canSwitchTemplate) {
        <p class="alert alert-info">{{ 'iep.templateStays' | transloco }}</p>
        <app-prepare-next />
      }
      @if (offered.failed()) {
        <app-load-failed (retry)="offered.reload()" />
      } @else if (offered.loading()) {
        <app-skeleton kind="form" />
      } @else if (i.canSwitchTemplate) {
        <p class="muted hint">
          {{ (isNew() ? 'iep.setUp.templateHint' : 'iep.setUp.switchHint') | transloco }}
        </p>
        <div class="cards">
          @for (c of cards(); track c.template.id) {
            <app-template-card
              [template]="c.template"
              [offered]="c.offered"
              [chosen]="c.template.id === i.template.id"
              [isDefault]="!!i.ageRange && c.template.id === offered.value()?.ageRangeTemplateId"
            />
          }
        </div>
      }

      @if (isNew()) {
        <div class="start">
          <button
            matButton="filled"
            type="button"
            [disabled]="offered.failed() || !!question()"
            [appWaits]="offered.loading() || store.busy()"
            [attr.aria-describedby]="question() ? 'answer-first' : null"
            (click)="start()"
          >
            {{ 'iep.setUp.start' | transloco }}
          </button>
          @if (question()) {
            <span id="answer-first">{{ 'iep.setUp.answerFirst' | transloco }}</span>
          }
        </div>
      }
    }
  `,
  styles: `
    .age,
    .ranges,
    .answers,
    .start {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 16px;
    }
    .age span {
      overflow-wrap: anywhere;
    }
    .ranges {
      margin-block-start: 12px;
      gap: 8px;
    }
    .ranges p {
      margin: 0;
    }
    /* A long name wraps instead of running off a phone. */
    .ranges button,
    .answers button {
      block-size: auto;
      min-block-size: 40px;
      padding-block: 8px;
      white-space: normal;
    }
    .question {
      margin-block-start: 16px;
    }
    .question p {
      margin: 0 0 8px;
      overflow-wrap: anywhere;
    }
    .heading {
      margin: 24px 0 4px;
      font-size: 17px;
      line-height: 24px;
      color: var(--color-primary-ink);
    }
    .hint {
      margin: 0 0 12px;
    }
    .cards {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr));
      gap: 16px;
    }
    .start {
      margin-block-start: 24px;
      font-weight: 500;
    }
  `,
})
export class IepSetUp implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();
  protected readonly drafts = inject(NewDrafts);
  protected readonly store = inject(IepStore);
  /** A Draft that was made by mistake is not started first. */
  protected readonly end = inject(EndActions);

  readonly iep = input.required<Iep>();
  /** The template whose page is open. */
  readonly templateId = input<string>();

  protected readonly choosing = signal(false);
  protected readonly error = signal<string | null>(null);
  /** The template of the Age range just chosen, while the page asks whether to switch to it. */
  protected readonly question = signal<IepEntry | null>(null);
  /** The API does not remember the question, so it is worked out when the page opens or was out of date. */
  private workOutQuestion = false;

  protected readonly offered = new Loaded<SetUpOptions>(
    () => this.api.setUpOptions(this.iep().id),
    (options) => {
      if (!this.workOutQuestion) return;
      this.workOutQuestion = false;
      this.question.set(this.openQuestion(options));
    },
  );

  /** Nobody has pressed start yet. */
  protected readonly isNew = computed(() => {
    const { status, setUpAt } = this.iep();
    return status === 'Draft' && !setUpAt;
  });
  protected readonly actions = computed<BarAction[]>(() =>
    this.isNew()
      ? []
      : [{ key: 'plan', labelKey: 'iep.setUp.toPlan', link: ['/iep/ieps', this.iep().id] }],
  );
  protected readonly age = computed(() => {
    this.translations();
    return ageInWords(
      this.iep().ageInMonths,
      this.language.code(),
      this.transloco.translate('iep.newborn'),
    );
  });
  protected readonly rangeButton = computed(() => {
    if (this.choosing()) return 'iep.setUp.closeRanges';
    return this.iep().ageRange ? 'iep.setUp.changeRange' : 'iep.setUp.chooseRange';
  });
  protected readonly opened = computed(() =>
    this.iep().canSwitchTemplate
      ? this.offered.value()?.templates.find((o) => o.id === this.templateId())
      : undefined,
  );
  /** Those that fit and the one the IEP has: the default of the Age range first, the standard one last. */
  protected readonly cards = computed((): Card[] => {
    const options = this.offered.value();
    if (!options) return [];
    const { template } = this.iep();
    const rank = (o: OfferedTemplate) =>
      o.id === options.ageRangeTemplateId ? 0 : o.isStandard ? 2 : 1;
    const cards = options.templates
      .filter((o) => o.fitsAgeRange || o.id === template.id)
      .sort((a, b) => rank(a) - rank(b))
      .map((o): Card => ({ template: o, offered: o }));
    return cards.some((c) => c.template.id === template.id)
      ? cards
      : [{ template, offered: null }, ...cards];
  });

  constructor() {
    focusAfterRemoval(() => [this.choosing(), this.question()]);
    effect(() => {
      this.store.outdated();
      untracked(() => {
        this.workOutQuestion = true;
        this.offered.reload();
      });
    });
  }

  hasUnsavedChanges(): boolean {
    return this.end.hasUnsavedChanges();
  }

  protected nameOf(entry: IepEntry): string {
    return localName(this.language.code(), entry.nameAr, entry.nameEn);
  }

  protected chooseRange(range: OfferedAgeRange): void {
    this.choosing.set(false);
    if (range.id === this.iep().ageRange?.id) return;
    this.error.set(null);
    this.store.save(
      (iep) =>
        this.api.chooseAgeRange(iep, range.id).pipe(
          map((chosen) => {
            this.question.set(chosen.otherTemplate);
            return chosen.iep;
          }),
        ),
      // Other templates fit now.
      { done: () => this.offered.reload(), refused: (key) => this.error.set(key) },
    );
  }

  /** From the page of the template, or as the answer to the question. Either way nothing is left to ask. */
  protected useTemplate(templateId: string): void {
    this.error.set(null);
    this.store.save((iep) => this.api.useTemplate(iep, templateId), {
      done: () => {
        this.question.set(null);
        if (this.templateId()) void this.router.navigate([], { queryParams: {} });
      },
      refused: (key) => this.error.set(key),
    });
  }

  protected start(): void {
    this.error.set(null);
    this.store.save((iep) => this.api.start(iep), {
      done: () => void this.router.navigate(['/iep/ieps', this.iep().id]),
      refused: (key) => this.error.set(key),
    });
  }

  /**
   * What is still to be asked about a new IEP whose Age range somebody chose. Whether they said no before is not known, so
   * it is asked once more: a start without an answer would be worse.
   */
  private openQuestion({ templates, ageRangeTemplateId }: SetUpOptions): IepEntry | null {
    const { ageRange, template, canSwitchTemplate } = this.iep();
    return this.isNew() &&
      canSwitchTemplate &&
      ageRange?.isChosen &&
      ageRangeTemplateId !== template.id
      ? (templates.find((o) => o.id === ageRangeTemplateId) ?? null)
      : null;
  }
}
