import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AuthService,
  BranchContextService,
  LanguageService,
  MyBranch,
  isOnlyGuardian,
  openAgain,
} from '@core';
import { MenuFocusDirective, TextLangDirective, joinNames, Sentence } from '@shared';

/**
 * The active branch, and a menu to switch to another one with the roles held there (AC-007). Shown only when
 * the user may work in more than one branch, and never to someone who is only a guardian: their children's
 * branches decide, not a choice. Switching reloads the permissions and re-opens the current page, so its guard
 * and data follow the new branch.
 */
@Component({
  selector: 'app-branch-switcher',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButton,
    MatIcon,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
    MenuFocusDirective,
    TranslocoPipe,
    TextLangDirective,
    Sentence,
  ],
  template: `
    @if (shown()) {
      <button
        matButton="outlined"
        type="button"
        class="switch"
        [class.beside-portals]="auth.hasBothPortals()"
        [matMenuTriggerFor]="menu"
        [attr.aria-label]="activeName() + ', ' + ('layout.switchBranch' | transloco)"
      >
        <mat-icon svgIcon="apartment" />
        <span class="name"
          ><bdi>{{ activeName() }}</bdi></span
        >
        <mat-icon class="arrow" svgIcon="arrow_drop_down" iconPositionEnd />
      </button>
      <mat-menu #menu="matMenu" xPosition="before">
        @for (branch of context.branches(); track branch.id) {
          <button
            mat-menu-item
            type="button"
            [class.on]="branch.id === context.activeBranchId()"
            [attr.aria-current]="branch.id === context.activeBranchId() ? 'true' : null"
            (click)="switchTo(branch)"
          >
            <span class="item">
              <span class="item-name">
                <bdi>{{ name(branch) }}</bdi>&ngsp;
                @if (!branch.isActive) {
                  <span class="inactive">{{ 'status.inactive' | transloco }}</span>
                }
              </span>
              <span class="roles"><app-sentence [names]="roles(branch)" /></span>
            </span>
          </button>
        }
      </mat-menu>
    }
  `,
  styles: `
    .switch {
      --mat-button-outlined-label-text-color: var(--color-text);
      flex-grow: 1;
    }
    .name {
      display: block;
      max-inline-size: 14rem;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .beside-portals {
      min-inline-size: 0;
    }
    @media (max-width: 560px) {
      /* The name is cut to the room the header leaves. The label around it shrinks too: see styles.scss. */
      .switch {
        min-inline-size: 0;
        padding-inline: 12px;
      }
      .name {
        max-inline-size: none;
      }
      /* The portal switch needs the room: only the icon, and the name stays in the label. */
      .beside-portals mat-icon {
        margin-inline: 0;
      }
      .beside-portals .name,
      .beside-portals .arrow {
        display: none;
      }
    }
    .item {
      display: flex;
      flex-direction: column;
      line-height: 1.35;
      padding-block: 4px;
    }
    .item-name {
      font-weight: 600;
    }
    .roles {
      font-size: 12px;
      color: var(--color-text-muted);
    }
    .on {
      background: var(--color-primary-soft);
    }
    .inactive {
      margin-inline-start: 8px;
      font-size: 12px;
      color: var(--color-neutral);
    }
  `,
})
export class BranchSwitcher {
  protected readonly context = inject(BranchContextService);
  protected readonly auth = inject(AuthService);
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);

  protected readonly shown = computed(() => {
    const branches = this.context.branches();
    return branches.length > 1 && !isOnlyGuardian(branches);
  });

  protected readonly activeName = computed(() => {
    const branch = this.context.activeBranch();
    return branch ? this.name(branch) : '';
  });

  protected name(branch: MyBranch): string {
    return this.language.code() === 'ar' ? branch.nameAr : branch.nameEn;
  }

  protected roles(branch: MyBranch): string {
    const ar = this.language.code() === 'ar';
    return joinNames(
      branch.roles.map((r) => (ar ? r.nameAr : r.nameEn)),
      ar ? '، ' : ', ',
    );
  }

  protected async switchTo(branch: MyBranch): Promise<void> {
    if (branch.id === this.context.activeBranchId() || !(await this.auth.switchBranch(branch.id))) {
      return;
    }
    await openAgain(this.router);
  }
}
