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
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasUnsavedChanges, LocalNamePipe, WaitsDirective, TextLangDirective } from '@shared';
import { IepApi } from '../data-access/iep.api';
import { IepStore } from '../data-access/iep.store';
import { IepPresentLevel } from '../data-access/models';
import { IEP_STYLES, IepTextPipe } from '../ui/iep-ui';
import { FormInPlace } from './form-in-place';
import {
  LEVEL_TEXTS,
  PresentLevelFields,
  levelTexts,
  presentLevelForm,
} from './present-level-fields';

/** The present level of one domain: the strengths and the needs, edited in both languages. */
@Component({
  selector: 'app-present-level-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    LocalNamePipe,
    IepTextPipe,
    MatButton,
    PresentLevelFields,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    @let l = level();
    <div class="title">
      <h3 #heading tabindex="-1">
        <bdi>{{ l.domain | localName }}</bdi>
      </h3>
      @if (canEdit() && !edits()) {
        <button matButton="outlined" type="button" (click)="place.open('edit')">
          {{ 'iep.edit' | transloco }}
          <span class="cdk-visually-hidden">{{ l.domain | localName }}</span>
        </button>
      }
    </div>
    @if (edits()) {
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      <form class="form" (submit)="$event.preventDefault(); save()" novalidate>
        <app-present-level-fields [form]="form" [idSuffix]="l.id" />
        <div class="form-actions">
          <button matButton type="button" [appWaits]="store.busy()" (click)="close()">
            {{ 'common.cancel' | transloco }}
          </button>
          <button matButton="filled" type="submit" [appWaits]="store.busy()">
            {{ 'common.save' | transloco }}
          </button>
        </div>
      </form>
    } @else {
      <dl class="fields">
        <dt>{{ 'iep.presentLevel.strengths' | transloco }}</dt>
        <dd class="text">
          <bdi>{{ (l.strengths | iepText) || '—' }}</bdi>
        </dd>
        <dt>{{ 'iep.presentLevel.needs' | transloco }}</dt>
        <dd class="text">
          <bdi>{{ (l.needs | iepText) || '—' }}</bdi>
        </dd>
      </dl>
    }
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        display: block;
      }
      :host + :host {
        margin-block-start: 16px;
        padding-block-start: 16px;
        border-block-start: 1px solid var(--color-border);
      }
      .title {
        margin-block-end: 8px;
      }
      h3 {
        margin: 0;
      }
    `,
  ],
})
export class PresentLevelEditor implements HasUnsavedChanges {
  private readonly api = inject(IepApi);
  protected readonly store = inject(IepStore);

  readonly level = input.required<IepPresentLevel>();
  readonly canEdit = input.required<boolean>();

  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  protected readonly place = new FormInPlace<'edit'>(() => this.heading().nativeElement.focus());
  protected readonly edits = computed(() => this.canEdit() && !!this.place.opened());
  protected readonly error = signal<string | null>(null);
  protected readonly form = presentLevelForm();

  constructor() {
    effect(() => {
      const level = this.level();
      // What was typed and not saved stays; a text that somebody else changed meanwhile is the newest.
      untracked(() => this.fill(level, false));
    });
  }

  hasUnsavedChanges(): boolean {
    const typed = levelTexts(this.form);
    return (
      this.canEdit() &&
      LEVEL_TEXTS.some(
        ({ key, part, lang }) =>
          this.form.controls[key].dirty && typed[part][lang] !== this.level()[part][lang],
      )
    );
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    if (!this.hasUnsavedChanges()) {
      this.close();
      return;
    }
    this.error.set(null);
    const texts = levelTexts(this.form);
    this.store.save((iep) => this.api.changePresentLevel(iep, this.level().id, texts), {
      done: () => this.close(),
      refused: (key) => this.error.set(key),
    });
  }

  /** Shows the texts as they are saved. */
  protected close(): void {
    this.fill(this.level(), true);
    this.error.set(null);
    this.place.close();
  }

  private fill(level: IepPresentLevel, all: boolean): void {
    for (const { key, part, lang } of LEVEL_TEXTS) {
      const control = this.form.controls[key];
      if (all || !control.dirty) control.reset(level[part][lang] ?? '');
    }
  }
}
