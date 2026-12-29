import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  TemplateRef,
  computed,
  contentChild,
  input,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { SectionTitle } from '@shared';
import { IEP_STYLES } from '../ui/iep-ui';
import { FormInPlace } from './form-in-place';

/**
 * A card with one thing in it that is changed where it stands: its form, the `#editor` template, takes the place of what the
 * card shows. An element with `below` stays under both.
 */
@Component({
  selector: 'app-edit-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, TranslocoPipe, MatButton, SectionTitle],
  template: `
    @let title = titleKey() | transloco;
    <section class="card">
      <div class="title">
        <h2 #heading class="card-title" tabindex="-1" [appSectionTitle]="title">{{ title }}</h2>
        @if (canEdit() && !edits()) {
          <button matButton="outlined" type="button" (click)="place.open('edit')">
            {{ editKey() | transloco }}
            <span class="cdk-visually-hidden">{{ title }}</span>
          </button>
        }
      </div>
      @if (edits()) {
        <div class="form"><ng-container *ngTemplateOutlet="editor()" /></div>
      } @else {
        <ng-content />
      }
      <ng-content select="[below]" />
    </section>
  `,
  styles: IEP_STYLES,
})
export class EditCard {
  readonly titleKey = input.required<string>();
  readonly canEdit = input.required<boolean>();
  /** The text of the button. */
  readonly editKey = input('iep.edit');

  protected readonly editor = contentChild.required<TemplateRef<unknown>>('editor');
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  protected readonly place = new FormInPlace<'edit'>(() => this.heading().nativeElement.focus());
  protected readonly edits = computed(() => this.canEdit() && !!this.place.opened());

  close(): void {
    this.place.close();
  }
}
