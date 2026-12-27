import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl } from '@angular/forms';
import { MatCheckbox } from '@angular/material/checkbox';
import { TranslocoPipe } from '@jsverse/transloco';
import { startWith, switchMap } from 'rxjs';
import { GUARDIAN_PARTS, GuardianPart } from '../data-access/models';

/**
 * The parts that a person chooses for the guardian. Only what they toggled is theirs: every other part takes the newest value, so
 * that a save undoes nothing that somebody else changed meanwhile.
 */
export class GuardianPartsChoice {
  readonly control = new FormControl<GuardianPart[]>([], { nonNullable: true });
  private newest: readonly GuardianPart[] = [];
  private readonly toggled = new Map<GuardianPart, boolean>();

  /** Shows the parts as they are now, but for those that were toggled and not saved. */
  follow(newest: readonly GuardianPart[]): void {
    this.newest = newest;
    this.show();
  }

  toggle(part: GuardianPart, isShown: boolean): void {
    if (isShown === this.newest.includes(part)) this.toggled.delete(part);
    else this.toggled.set(part, isShown);
    this.show();
  }

  private show(): void {
    // Before the value, whose listeners ask for it.
    if (this.toggled.size) this.control.markAsDirty();
    else this.control.markAsPristine();
    this.control.setValue(
      GUARDIAN_PARTS.filter((p) => this.toggled.get(p) ?? this.newest.includes(p)),
    );
  }
}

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
          <mat-checkbox
            [checked]="chosen().includes(part)"
            (change)="choice().toggle(part, $event.checked)"
          >
            {{ 'iep.guardianParts.' + part | transloco }}
          </mat-checkbox>
        }
      </div>
    }
    <p>{{ 'iep.guardianView.readPresentLevel' | transloco }}</p>
    <p>{{ 'iep.guardianView.progress' | transloco }}</p>
    <p>{{ 'iep.guardianView.sessionDetails' | transloco }}</p>
    <p class="muted">
      {{
        (hasEnded() ? 'iep.guardianView.nothingToShow' : 'iep.guardianView.nothingYet') | transloco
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
  readonly choice = input.required<GuardianPartsChoice>();
  /** The parts that the settings select. Those that are off by default then stand apart. */
  readonly fromSettings = input<readonly GuardianPart[] | null>(null);

  /** The IEP ended, so nothing is still to come. */
  readonly hasEnded = input(false);

  protected readonly chosen = toSignal(
    toObservable(this.choice).pipe(
      switchMap(({ control }) => control.valueChanges.pipe(startWith(control.value))),
    ),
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
}
