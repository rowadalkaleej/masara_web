import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  BarAction,
  LocalNamePipe,
  PageHeader,
  Tag,
  TitleActions,
  TextLangDirective,
  Sentence,
} from '@shared';
import { IepStudent, OfferedTemplate } from '../data-access/models';
import { IEP_STYLES, IepNamesPipe, IepStudentLinePipe, IepTextPipe } from '../ui/iep-ui';
import { SettingGroup } from '../ui/setting-group';
import { SETTING_GROUPS } from '../ui/setting-text';

/** An IEP template to read, opened from its card, with one button to use it for the IEP. */
@Component({
  selector: 'app-template-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    PageHeader,
    LocalNamePipe,
    IepNamesPipe,
    IepStudentLinePipe,
    IepTextPipe,
    SettingGroup,
    Tag,
    TitleActions,
    TextLangDirective,
    Sentence,
  ],
  host: { tabindex: '-1' },
  template: `
    @let o = template();
    <app-page-header [title]="o | localName" [subtitle]="student() | iepStudentLine">
      <app-title-actions actions [inBar]="actions()" />
    </app-page-header>
    @if (error(); as e) {
      <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
    }
    <div class="columns">
      <section class="card">
        <h2 class="card-title">{{ 'iep.settingsCard.groups.about' | transloco }}</h2>
        @if (chosen()) {
          <p>
            <app-tag tone="information">{{ 'iep.setUp.chosen' | transloco }}</app-tag>
          </p>
        }
        <dl class="fields">
          <dt>{{ 'iep.setUp.ages' | transloco }}</dt>
          <dd class="ages">
            <app-sentence [names]="(o.ageRanges | iepNames) || ('iep.offer.allAges' | transloco)" />
          </dd>
          <dt>{{ 'iep.setUp.whenToUse' | transloco }}</dt>
          <dd>
            <bdi>{{ (o.whenToUse | iepText) || ('iep.setUp.noNote' | transloco) }}</bdi>
          </dd>
        </dl>
        @if (o.isStandard) {
          <p class="muted">{{ 'iep.setUp.standardNote' | transloco }}</p>
        }
      </section>
      @for (g of groups; track g.key) {
        <section class="card">
          <h2 class="card-title">{{ 'iep.settingsCard.groups.' + g.key | transloco }}</h2>
          <app-setting-group [group]="g.key" [settings]="o.settings" />
        </section>
      }
    </div>
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        display: block;
        outline: none;
      }
      .columns {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 26rem), 1fr));
        align-items: start;
        gap: 16px;
      }
      .card + .card {
        margin-block-start: 0;
      }
      p {
        margin: 0 0 12px;
      }
      dl + p {
        margin: 12px 0 0;
      }
    `,
  ],
})
export class TemplatePage {
  readonly template = input.required<OfferedTemplate>();
  readonly student = input.required<IepStudent>();
  /** The IEP has it. */
  readonly chosen = input.required<boolean>();
  readonly busy = input(false);
  readonly error = input<string | null>(null);
  readonly use = output<void>();

  protected readonly actions = computed<BarAction[]>(() => {
    const back: BarAction = { key: 'back', labelKey: 'iep.setUp.back', link: [] };
    if (this.chosen()) return [back];
    return [
      back,
      {
        key: 'use',
        labelKey: 'iep.setUp.use',
        isMain: true,
        waits: this.busy(),
        run: () => this.use.emit(),
      },
    ];
  });
  protected readonly groups = SETTING_GROUPS;

  constructor() {
    // It replaces the cards on the same page: start at its top, and tell a screen reader where the user is.
    const host = inject<ElementRef<HTMLElement>>(ElementRef);
    afterNextRender(() => host.nativeElement.focus());
  }
}
