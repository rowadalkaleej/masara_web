import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  Injector,
  afterNextRender,
  afterRenderEffect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { Params, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';

interface Named {
  /** Tells it apart from the others. Its button in the title bar has it as a class. */
  key: string;
  /** Translation key of its name. */
  labelKey: string;
  icon?: string;
}

/** Leads to a page. */
export interface LeadingAction extends Named {
  link: string | readonly unknown[];
  queryParams?: Params;
  run?: never;
  submenu?: never;
}

/** Does something here. */
export interface RunningAction extends Named {
  run: () => void;
  isDisabled?: boolean;
  /** Something is sent or read for it. Its button keeps the focus and does nothing. In a menu it is disabled. */
  waits?: boolean;
  link?: never;
  submenu?: never;
}

/** Opens a menu of its own. */
export interface SubmenuAction extends Named {
  submenu: readonly RunningAction[];
  link?: never;
  run?: never;
}

/** Something that has a button in a title bar. */
export type BarAction = (LeadingAction | RunningAction) & {
  /** Its button is filled. */
  isMain?: boolean;
  /** For one whose button has no icon, while the others in the menu have one. */
  menuIcon?: string;
};

/** Something that can be done from the menu of a title bar. */
export type MenuAction = BarAction | SubmenuAction;

/** The menu of a title bar, called "More" unless it is given another name. */
@Component({
  selector: 'app-title-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButton, MatIcon, MatMenu, MatMenuItem, MatMenuTrigger, RouterLink, TranslocoPipe],
  template: `
    <button
      matButton="outlined"
      type="button"
      [matMenuTriggerFor]="menu"
      (menuOpened)="open.set(true)"
      (menuClosed)="closed()"
    >
      {{ labelKey() | transloco }}
      <mat-icon svgIcon="arrow_drop_down" iconPositionEnd />
    </button>
    <mat-menu #menu="matMenu" xPosition="before">
      @for (a of actions(); track a.key) {
        @if (a.run) {
          <button
            mat-menu-item
            type="button"
            [attr.data-action]="a.key"
            [disabled]="a.isDisabled || a.waits"
            (click)="choose(a)"
          >
            @if (a.icon; as icon) {
              <mat-icon [svgIcon]="icon" />
            }
            {{ a.labelKey | transloco }}
          </button>
        } @else if (a.submenu) {
          <button
            mat-menu-item
            type="button"
            [attr.data-action]="a.key"
            [matMenuTriggerFor]="submenu"
          >
            @if (a.icon; as icon) {
              <mat-icon [svgIcon]="icon" />
            }
            {{ a.labelKey | transloco }}
          </button>
          <mat-menu #submenu="matMenu">
            @for (item of a.submenu; track item.key) {
              <button
                mat-menu-item
                type="button"
                [disabled]="item.isDisabled || item.waits"
                (click)="choose(item)"
              >
                {{ item.labelKey | transloco }}
              </button>
            }
          </mat-menu>
        } @else {
          <a
            mat-menu-item
            [attr.data-action]="a.key"
            [routerLink]="a.link"
            [queryParams]="a.queryParams"
          >
            @if (a.icon; as icon) {
              <mat-icon [svgIcon]="icon" />
            }
            {{ a.labelKey | transloco }}
          </a>
        }
      }
    </mat-menu>
  `,
})
export class TitleMenu {
  readonly actions = input.required<readonly MenuAction[]>();
  readonly labelKey = input('common.more');
  protected readonly open = signal(false);
  readonly isOpen = this.open.asReadonly();
  private readonly trigger = viewChild.required(MatMenuTrigger);
  private readonly menu = viewChild.required(MatMenu);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  constructor() {
    const { document } = this;
    // The one that had the focus in the open menu can go away.
    afterRenderEffect(() => {
      this.actions();
      const isLost = !document.activeElement || document.activeElement === document.body;
      if (untracked(this.isOpen) && isLost) untracked(this.menu).focusFirstItem();
    });
  }

  /** Its button gets the focus. */
  focus(): void {
    this.trigger().focus();
  }

  /**
   * A menu that is closed before it was drawn still gives the focus to its first entry, which then goes away with it. The button
   * gets it back.
   */
  protected closed(): void {
    this.open.set(false);
    afterNextRender(
      () => {
        const panel = this.document.getElementById(this.menu().panelId);
        if (panel?.contains(this.document.activeElement)) this.focus();
      },
      { injector: this.injector },
    );
  }

  /** The menu closes first and gives the focus back to its button, where it returns to after a dialog. */
  protected choose(action: RunningAction): void {
    this.trigger().closeMenu();
    // A menu inside this one can take it when it closes.
    this.focus();
    action.run();
  }
}
