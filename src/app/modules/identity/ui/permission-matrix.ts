import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatTooltip } from '@angular/material/tooltip';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AccessLevel,
  PermissionGroup,
  PermissionItem,
  PermissionModule,
} from '../data-access/models';

const RANK: Record<AccessLevel, number> = { branch: 0, platform: 1 };

/** Why a permission cannot be ticked, as a translation key, or null when it can. */
export function lockReason(
  item: PermissionItem,
  roleLevel: AccessLevel,
  editorHolds: (code: string) => boolean,
  editable: boolean,
): string | null {
  if (!editable) {
    return 'identity.matrix.readOnly';
  }
  if (item.isOrganizationAdministratorOnly) {
    return 'identity.matrix.organizationAdministratorOnly';
  }
  if (RANK[item.minimumLevel] > RANK[roleLevel]) {
    return 'identity.matrix.aboveLevel';
  }
  if (!editorHolds(item.code)) {
    return 'identity.matrix.notHeld';
  }
  return null;
}

/**
 * The role's permissions grouped by module, then by group, with select-all per group (BR-IAM-004). A code
 * above the role's level, or one the editor does not hold, is disabled with the reason in a tooltip.
 */
@Component({
  selector: 'app-permission-matrix',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatCheckbox, MatTooltip, TranslocoPipe],
  template: `
    @for (module of catalog(); track module.module) {
      <section class="module">
        <h3>{{ module.labelKey | transloco }}</h3>
        <div class="groups">
          @for (group of module.groups; track group.group) {
            <fieldset class="group">
              <legend>
                <mat-checkbox
                  [checked]="groupState(group) === 'all'"
                  [indeterminate]="groupState(group) === 'some'"
                  [disabled]="selectable(group).length === 0"
                  (change)="toggleGroup(group, $event.checked)"
                >
                  <strong>{{ group.labelKey | transloco }}</strong>
                </mat-checkbox>
              </legend>
              @for (item of group.permissions; track item.code) {
                @let reason = reasonFor(item);
                <div
                  class="item"
                  [matTooltip]="reason ? (reason | transloco) : ''"
                  matTooltipPosition="above"
                >
                  <mat-checkbox
                    [checked]="selected().has(item.code)"
                    [disabled]="reason !== null"
                    (change)="toggle(item.code, $event.checked)"
                  >
                    {{ item.labelKey | transloco }}
                    <span class="code" dir="ltr">{{ item.code }}</span>
                  </mat-checkbox>
                </div>
              }
            </fieldset>
          }
        </div>
      </section>
    }
  `,
  styles: `
    .module + .module {
      margin-block-start: 16px;
    }
    h3 {
      margin: 0 0 8px;
      font-size: 14px;
      font-weight: 700;
      color: var(--color-primary-ink);
    }
    .groups {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(18rem, 1fr));
      gap: 12px;
    }
    .group {
      min-width: 0;
      margin: 0;
      padding: 8px 12px 10px;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-sm);
      background: var(--color-surface-muted);
    }
    legend {
      padding-inline: 4px;
    }
    .item {
      display: block;
      min-width: 0;
    }
    .code {
      display: block;
      overflow-wrap: anywhere;
      font-size: 12px;
      color: var(--color-text-muted);
    }
  `,
})
export class PermissionMatrix {
  readonly catalog = input.required<PermissionModule[]>();
  readonly level = input.required<AccessLevel>();
  readonly selected = input.required<ReadonlySet<string>>();
  readonly editable = input(true);
  /** The editor's own permissions in the active scope; codes outside it are locked. */
  readonly editorPermissions = input.required<ReadonlySet<string>>();

  readonly selectedChange = output<ReadonlySet<string>>();

  private readonly reasons = computed(() => {
    const map = new Map<string, string | null>();
    const holds = (code: string) => this.editorPermissions().has(code);
    for (const module of this.catalog()) {
      for (const group of module.groups) {
        for (const item of group.permissions) {
          map.set(item.code, lockReason(item, this.level(), holds, this.editable()));
        }
      }
    }
    return map;
  });

  protected reasonFor(item: PermissionItem): string | null {
    return this.reasons().get(item.code) ?? null;
  }

  protected selectable(group: PermissionGroup): PermissionItem[] {
    return group.permissions.filter((p) => this.reasonFor(p) === null);
  }

  protected groupState(group: PermissionGroup): 'all' | 'some' | 'none' {
    const count = group.permissions.filter((p) => this.selected().has(p.code)).length;
    return count === 0 ? 'none' : count === group.permissions.length ? 'all' : 'some';
  }

  protected toggle(code: string, checked: boolean): void {
    const next = new Set(this.selected());
    if (checked) {
      next.add(code);
    } else {
      next.delete(code);
    }
    this.selectedChange.emit(next);
  }

  protected toggleGroup(group: PermissionGroup, checked: boolean): void {
    const next = new Set(this.selected());
    for (const item of this.selectable(group)) {
      if (checked) {
        next.add(item.code);
      } else {
        next.delete(item.code);
      }
    }
    this.selectedChange.emit(next);
  }
}
