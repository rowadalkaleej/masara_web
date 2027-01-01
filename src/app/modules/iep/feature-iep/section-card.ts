import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  TemplateRef,
  computed,
  contentChild,
  inject,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { ConfirmService, SectionTitle, Tag, WaitsDirective, TextLangDirective } from '@shared';
import { Observable } from 'rxjs';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { Iep } from '../data-access/models';
import {
  IepSection,
  NamedObjective,
  SECTION_KEYS,
  SectionName,
} from '../data-access/section-models';
import { IEP_ITEM_STYLES, IEP_STYLES, IepTextPipe } from '../ui/iep-ui';
import { FormInPlace } from './form-in-place';
import { partTitleId } from './iep-titles';

/** The id of the title of a section, which takes the focus when the section is added. */
export const sectionTitleId = (section: SectionName): string => `section-${section}`;

/**
 * The card of an optional section: its title, the button that adds an entry, and the one that hides the section again. The
 * form of a new entry is the `#adder` template in it.
 */
@Component({
  selector: 'app-section-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, TranslocoPipe, MatButton, Tag, SectionTitle, WaitsDirective],
  template: `
    @let name = 'iep.sections.names.' + section() | transloco;
    <section class="card">
      <div class="title">
        <h2 #heading class="card-title" tabindex="-1" [id]="titleId()" [appSectionTitle]="name">
          {{ name }}
        </h2>
        <div class="buttons">
          @if (state().canRemove) {
            <button matButton type="button" [appWaits]="store.busy()" (click)="hide()">
              {{ 'iep.sections.hide' | transloco }}
              <span class="cdk-visually-hidden">{{ name }}</span>
            </button>
          }
          @if (addKey(); as key) {
            @if (!adds()) {
              <button matButton="outlined" type="button" (click)="place.open(key)">
                {{ key | transloco }}
              </button>
            }
          }
        </div>
      </div>
      @if (needsEntry()) {
        <p>
          <app-tag tone="waiting">{{ 'iep.sections.needed' | transloco }}</app-tag>
        </p>
      }
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      @if (adds()) {
        <div class="form"><ng-container *ngTemplateOutlet="adder()" /></div>
      }
      <ng-content />
    </section>
  `,
  styles: [
    IEP_STYLES,
    `
      p {
        margin: 0 0 8px;
      }
      .buttons {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .form {
        margin-block-end: 12px;
      }
    `,
  ],
})
export class SectionCard {
  private readonly api = inject(IepApi);
  protected readonly store = inject(IepStore);

  readonly section = input.required<SectionName>();
  readonly state = input.required<IepSection>();
  /** The text of the button that adds something. Null for who may not. */
  readonly addKey = input<string | null>(null);
  /** The section is gone, and the focus with it. */
  readonly gone = output<void>();

  protected readonly adder = contentChild.required<TemplateRef<unknown>>('adder');
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  protected readonly titleId = computed(() => sectionTitleId(this.section()));
  protected readonly error = signal<string | null>(null);
  protected readonly place = new FormInPlace<string>(() => this.focus());
  /** The form is that of the button it was opened with. */
  protected readonly adds = computed(
    () => !!this.addKey() && this.place.opened() === this.addKey(),
  );
  /** A consultation is logged on an Active IEP only, so none can be asked for before the activation. */
  protected readonly needsEntry = computed(() => {
    const { state, hasEntry } = this.state();
    return (
      state === 'Required' &&
      !hasEntry &&
      this.section() !== 'Consultation' &&
      this.store.iep()?.status === 'Draft'
    );
  });

  focus(): void {
    this.heading().nativeElement.focus();
  }

  /** Closes the form of a new entry. */
  close(): void {
    this.place.close();
  }

  protected hide(): void {
    const section = this.section();
    this.error.set(null);
    this.store.save((iep) => this.api.removeSection(iep, section), {
      done: () => this.gone.emit(),
      refused: (key) => this.error.set(key),
      stillShown: (iep) => iep.sections[SECTION_KEYS[section]].section.isShown,
    });
  }
}

/**
 * One entry of an optional section, or one review: its name, what it says, and for who may edit it the buttons to change it where it
 * stands and to take it out. Its form is the `#editor` template in it. An element with `mark` stands beside the name.
 */
@Component({
  selector: 'app-section-entry',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, TranslocoPipe, MatButton, WaitsDirective, TextLangDirective],
  template: `
    @if (isOpen() === null) {
      <h3 #heading tabindex="-1" [attr.id]="titleId()">
        <ng-container [ngTemplateOutlet]="title" />
      </h3>
      <ng-container [ngTemplateOutlet]="body" />
    } @else {
      <details #fold [open]="isOpen()" (toggle)="isOpen.set(fold.open)">
        <summary #heading [attr.id]="titleId()">
          <ng-container [ngTemplateOutlet]="title" />
        </summary>
        <ng-container [ngTemplateOutlet]="body" />
      </details>
    }
    <ng-template #title>
      <bdi>{{ name() }}</bdi>
      &ngsp;<ng-content select="[mark]" />
    </ng-template>
    <ng-template #body>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      @if (edits()) {
        <div class="form"><ng-container *ngTemplateOutlet="editor()" /></div>
      } @else {
        <ng-content />
        @if (canEdit()) {
          <div class="actions">
            <button matButton="outlined" type="button" (click)="edit()">
              {{ 'iep.edit' | transloco }}
              <span class="cdk-visually-hidden">{{ name() }}</span>
            </button>
            @if (removeKey()) {
              <button
                matButton="outlined"
                type="button"
                [appWaits]="store.busy()"
                (click)="askToRemove()"
              >
                {{ 'common.remove' | transloco }}
                <span class="cdk-visually-hidden">{{ name() }}</span>
              </button>
            }
          </div>
        }
      }
    </ng-template>
  `,
  styles: [
    IEP_STYLES,
    IEP_ITEM_STYLES,
    `
      summary {
        padding-block: 4px;
        font-weight: 700;
        overflow-wrap: anywhere;
        cursor: pointer;
      }
      details[open] > summary {
        margin-block-end: 8px;
      }
    `,
  ],
})
export class SectionEntry {
  private readonly confirm = inject(ConfirmService);
  protected readonly store = inject(IepStore);

  /** Both functions below get it. */
  readonly entryId = input('');
  readonly name = input.required<string>();
  readonly canEdit = input.required<boolean>();
  /** Whether it is unfolded. Null for one that does not fold. */
  readonly isOpen = model<boolean | null>(null);
  /** Where the title and the message of the question are. Without it, it cannot be taken out. */
  readonly removeKey = input<string | null>(null);
  readonly remove = input<(iep: Iep, id: string) => Observable<Iep>>();
  /** Whether it still stands on an IEP that was read again. */
  readonly isThere = input<(iep: Iep, id: string) => boolean>(() => true);
  /** It is gone, and the focus with it. */
  readonly removed = output<void>();

  protected readonly titleId = computed(() =>
    this.entryId() ? partTitleId(this.entryId()) : null,
  );
  protected readonly editor = contentChild.required<TemplateRef<unknown>>('editor');
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  protected readonly error = signal<string | null>(null);
  private readonly place = new FormInPlace<'edit'>(() => this.heading().nativeElement.focus());
  protected readonly edits = computed(() => this.canEdit() && !!this.place.opened());

  close(): void {
    this.place.close();
  }

  /** Saves a change that needs no form. The entry says why it was refused. */
  send(
    change: (iep: Iep) => Observable<Iep>,
    then: { done?: () => void; refused?: () => void } = {},
  ): void {
    const isThere = this.isThere();
    const id = this.entryId();
    this.error.set(null);
    this.store.save(change, {
      done: then.done,
      refused: (key) => {
        this.error.set(key);
        then.refused?.();
      },
      stillShown: (iep) => isThere(iep, id),
    });
  }

  protected edit(): void {
    this.error.set(null);
    this.place.open('edit');
  }

  protected async askToRemove(): Promise<void> {
    const remove = this.remove()!;
    const id = this.entryId();
    const sure = await this.confirm.ask({
      titleKey: `${this.removeKey()}.title`,
      messageKey: `${this.removeKey()}.message`,
      params: { name: this.name() },
      acceptKey: 'common.remove',
      danger: true,
    });
    if (sure) this.send((iep) => remove(iep, id), { done: () => this.removed.emit() });
  }
}

/** An objective that a section names, with what keeps it from being worked on. */
@Component({
  selector: 'app-named-objective',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, IepTextPipe, Tag, TextLangDirective],
  template: `
    @let o = objective();
    @if (showsName()) {
      <bdi>{{ o.performance | iepText }}</bdi>
    }
    @if (o.isPending) {
      <app-tag tone="waiting">{{ 'iep.sections.pending' | transloco }}</app-tag>
    } @else if (o.status === 'Stopped' || o.status === 'Mastered') {
      <app-tag>{{ 'iep.objectives.statuses.' + o.status | transloco }}</app-tag>
    }
  `,
})
export class NamedObjectiveView {
  readonly objective = input.required<NamedObjective>();
  /** False where the name stands beside it already. */
  readonly showsName = input(true);
}
