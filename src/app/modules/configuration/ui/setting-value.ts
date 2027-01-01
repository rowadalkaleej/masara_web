import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TextLangDirective } from '@shared';
import { SettingValue, SettingValueType } from '../data-access/models';

/** Translation key and parameters for a value shown as text (enum and language values are translated). */
export function valueKey(
  key: string,
  type: SettingValueType,
  value: SettingValue,
  sensitive = false,
): { key: string; params?: Record<string, unknown>; raw?: string } {
  if (sensitive) {
    return { key: 'configuration.values.hidden' };
  }
  if (value === null || value === undefined || value === '') {
    return { key: 'configuration.values.none' };
  }
  if (type === 'boolean') {
    return { key: value ? 'configuration.values.yes' : 'configuration.values.no' };
  }
  if (type === 'language') {
    return { key: `configuration.values.language.${value}` };
  }
  if (type === 'enum') {
    return { key: `configuration.settings.${key}.values.${value}` };
  }
  return { key: '', raw: String(value) };
}

/** A setting's value as people read it: translated choices, yes/no, "Not set", hidden when sensitive. */
@Component({
  selector: 'app-setting-value',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, TextLangDirective],
  template: `
    @if (shown(); as v) {
      @if (v.raw !== undefined) {
        <span class="raw" dir="ltr"
          ><bdi>{{ v.raw }}</bdi></span
        >
      } @else {
        <span [class.muted]="isEmpty()">{{ v.key | transloco }}</span>
      }
    }
  `,
  styles: `
    .raw {
      font-variant-numeric: tabular-nums;
      overflow-wrap: anywhere;
    }
  `,
})
export class SettingValueText {
  readonly settingKey = input.required<string>();
  readonly type = input.required<SettingValueType>();
  readonly value = input.required<SettingValue>();
  readonly sensitive = input(false);

  protected readonly shown = computed(() =>
    valueKey(this.settingKey(), this.type(), this.value(), this.sensitive()),
  );
  protected readonly isEmpty = computed(
    () => this.sensitive() || this.value() === null || this.value() === '',
  );
}
