import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { LanguageService } from '@core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Tag, translationChanges } from '@shared';
import { IepSettingsValues } from '../data-access/models';
import { IEP_STYLES } from './iep-ui';
import { SETTING_GROUPS, SettingKey, settingText } from './setting-text';

/** Why a section that the settings hide is on the IEP: a Supervisor added it, or somebody wrote in it. */
export type ShownAnyway = Partial<Record<SettingKey, 'added' | 'written'>>;

/** The settings of one heading to read, those that a person changed marked. */
@Component({
  selector: 'app-setting-group',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, Tag],
  template: `
    <dl class="fields">
      @for (row of rows(); track row.key) {
        <dt>{{ 'iep.settings.' + row.key | transloco }}</dt>
        <dd>
          {{ row.text }}
          @if (changedByHand().includes(row.key)) {
            <app-tag>{{ 'iep.settingsCard.byHand' | transloco }}</app-tag>
          }
        </dd>
      }
    </dl>
    @if (group() === 'progress') {
      <p class="muted">{{ 'iep.settingsCard.objectivesHint' | transloco }}</p>
    }
  `,
  styles: [
    IEP_STYLES,
    `
      p {
        margin: 8px 0 0;
        font-size: 13px;
      }
    `,
  ],
})
export class SettingGroup {
  private readonly language = inject(LanguageService);
  private readonly transloco = inject(TranslocoService);
  private readonly translations = translationChanges();

  /** A key of `SETTING_GROUPS`. */
  readonly group = input.required<string>();
  readonly settings = input.required<IepSettingsValues>();
  readonly changedByHand = input<readonly string[]>([]);
  /** Those that are not shown. */
  readonly without = input<readonly string[]>([]);
  readonly shownAnyway = input<ShownAnyway>({});

  protected readonly rows = computed(() => {
    this.translations();
    const lang = this.language.code();
    const t = (key: string, params?: Record<string, unknown>) =>
      this.transloco.translate<string>(key, params);
    return SETTING_GROUPS.find((g) => g.key === this.group())!
      .settings.filter((key) => !this.without().includes(key))
      .map((key) => {
        const why = this.shownAnyway()[key];
        const text = why
          ? t(`iep.settingsCard.shownAnyway.${why}`)
          : settingText(key, this.settings(), lang, t);
        return { key, text };
      });
  });
}
