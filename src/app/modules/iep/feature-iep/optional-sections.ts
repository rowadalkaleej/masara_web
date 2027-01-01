import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChildren,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges, SectionTitle, WaitsDirective } from '@shared';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { Iep } from '../data-access/models';
import { SECTIONS, SECTION_KEYS, SectionName } from '../data-access/section-models';
import { IEP_STYLES } from '../ui/iep-ui';
import { BehaviourPlanCard } from './behaviour-plan-card';
import { ConsultationCard } from './consultation-card';
import { FamilyRoleCard } from './family-role-card';
import { sectionTitleId } from './section-card';
import { TransitionPlanCard } from './transition-plan-card';

/** The optional sections that are on the IEP, and one card to add the hidden ones for who may. */
@Component({
  selector: 'app-optional-sections',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    BehaviourPlanCard,
    ConsultationCard,
    FamilyRoleCard,
    MatButton,
    TransitionPlanCard,
    SectionTitle,
    WaitsDirective,
  ],
  template: `
    @let i = iep();
    @for (name of shown(); track name) {
      @switch (name) {
        @case ('BehaviourPlan') {
          <app-behaviour-plan-card class="part" [iep]="i" (gone)="focusOn(adderId)" />
        }
        @case ('TransitionPlan') {
          <app-transition-plan-card class="part" [iep]="i" (gone)="focusOn(adderId)" />
        }
        @case ('FamilyRole') {
          <app-family-role-card class="part" [iep]="i" (gone)="focusOn(adderId)" />
        }
        @case ('Consultation') {
          <app-consultation-card class="part" [iep]="i" (gone)="focusOn(adderId)" />
        }
      }
    }
    @if (error(); as e) {
      <div class="alert alert-danger part" role="alert">{{ e | transloco }}</div>
    }
    @if (toAdd().length) {
      <section class="card part to-add">
        <h2
          class="card-title"
          tabindex="-1"
          [id]="adderId"
          [appSectionTitle]="'iep.sections.title' | transloco"
        >
          {{ 'iep.sections.title' | transloco }}
        </h2>
        <div class="buttons">
          @for (name of toAdd(); track name) {
            <button
              matButton="outlined"
              type="button"
              [appWaits]="store.busy()"
              (click)="add(name)"
            >
              {{ 'iep.sections.add.' + name | transloco }}
            </button>
          }
        </div>
      </section>
    }
  `,
  styles: [
    IEP_STYLES,
    `
      :host,
      .part {
        display: block;
      }
      .part + .part {
        margin-block-start: 16px;
      }
      .buttons {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
    `,
  ],
})
export class OptionalSections implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  protected readonly store = inject(IepStore);

  readonly iep = input.required<Iep>();

  protected readonly adderId = 'sections-to-add';
  protected readonly error = signal<string | null>(null);
  protected readonly shown = computed(() => this.namesWith('isShown'));
  protected readonly toAdd = computed(() => this.namesWith('canAdd'));

  private readonly behaviour = viewChildren(BehaviourPlanCard);
  private readonly transition = viewChildren(TransitionPlanCard);
  private readonly family = viewChildren(FamilyRoleCard);
  private readonly consultation = viewChildren(ConsultationCard);

  hasUnsavedChanges(): boolean {
    return [
      ...this.behaviour(),
      ...this.transition(),
      ...this.family(),
      ...this.consultation(),
    ].some((card) => card.hasUnsavedChanges());
  }

  protected add(name: SectionName): void {
    this.error.set(null);
    this.store.save((iep) => this.api.addSection(iep, name), {
      done: () => this.focusOn(sectionTitleId(name)),
      refused: (key) => this.error.set(key),
    });
  }

  /** The button that was pressed is gone, so what came in its place takes the focus. */
  protected focusOn(id: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(`#${id}`)?.focus(), {
      injector: this.injector,
    });
  }

  private namesWith(mark: 'isShown' | 'canAdd'): SectionName[] {
    const { sections } = this.iep();
    // A family can have done a suggested activity while the family role itself is not on the IEP.
    const hasDone = !!sections.familyRole.doneMarks?.length;
    return SECTIONS.filter(
      (name) =>
        sections[SECTION_KEYS[name]].section[mark] ||
        (mark === 'isShown' && name === 'FamilyRole' && hasDone),
    );
  }
}
