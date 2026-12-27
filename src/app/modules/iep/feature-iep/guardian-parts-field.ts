import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl } from '@angular/forms';
import { MatCheckbox } from '@angular/material/checkbox';
import { TranslocoPipe } from '@jsverse/transloco';
import { startWith, switchMap } from 'rxjs';
import { GUARDIAN_PARTS, GuardianPart } from '../data-access/models';

/** Which parts of the IEP the guardian sees, with what a guardian is never shown. */
@Component({
  selector: 'app-guardian-parts-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, MatCheckbox],
  template: `
    @for (group of groups(); track group.key) {
      <div role="group" [attr.aria-labelledby]="'guardian-parts-' + group.key">
        <p class="name" [id]="'guardian-parts-' + group.key">
          {{ 'iep.guardianView.groups.' + group.key | transloco }}
        </p>
        @for (part of group.parts; track part) {
          <mat-checkbox [checked]="chosen().includes(part)" (change)="toggle(part, $event.checked)">
            {{ 'iep.guardianParts.' + part | transloco }}
          </mat-checkbox>
        }
      </div>
    }
    <p class="muted">
      {{
        (hasEnded() ? 'iep.guardianView.nothingRecorded' : 'iep.guardianView.nothingYet')
          | transloco
      }}
    </p>
    <p class="muted">{{ 'iep.guardianView.never' | transloco }}</p>
  `,
  styles: `
    :host {
      display: grid;
      gap: 12px;
      grid-column: 1 / -1;
    }
    [role='group'] {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr));
    }
    p {
      margin: 0;
    }
    .name {
      grid-column: 1 / -1;
      font-weight: 500;
    }
  `,
})
export class GuardianPartsField {
  readonly control = input.required<FormControl<GuardianPart[]>>();
  /** The parts that the settings select. Those that are off by default then stand apart. */
  readonly fromSettings = input<readonly GuardianPart[] | null>(null);

  /** The IEP ended, so nothing is still to come. */
  readonly hasEnded = input(false);

  protected readonly chosen = toSignal(
    toObservable(this.control).pipe(switchMap((c) => c.valueChanges.pipe(startWith(c.value)))),
    { initialValue: [] as GuardianPart[] },
  );
  protected readonly groups = computed(() => {
    const selected = this.fromSettings();
    if (!selected) return [{ key: 'all', parts: GUARDIAN_PARTS }];
    return [
      { key: 'fromSettings', parts: GUARDIAN_PARTS.filter((p) => selected.includes(p)) },
      { key: 'offByDefault', parts: GUARDIAN_PARTS.filter((p) => !selected.includes(p)) },
    ].filter((group) => group.parts.length);
  });

  protected toggle(part: GuardianPart, isShown: boolean): void {
    const control = this.control();
    control.markAsDirty();
    control.setValue(
      GUARDIAN_PARTS.filter((p) => (p === part ? isShown : control.value.includes(p))),
    );
  }
}
