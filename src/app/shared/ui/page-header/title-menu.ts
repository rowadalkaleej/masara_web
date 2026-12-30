import { ChangeDetectionStrategy, Component, input, viewChild } from '@angular/core';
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
  link?: never;
  submenu?: never;
}

/** Opens a menu of its own. */
export interface SubmenuAction extends Named {
  submenu: readonly RunningAction[];
  link?: never;
  run?: never;
}

/** Something that has a button in a title bar. The main one is filled. */
export type BarAction = (LeadingAction | RunningAction) & { isMain?: boolean };

/** Something that can be done from the menu of a title bar. */
export type MenuAction = BarAction | SubmenuAction;

/** The menu of a title bar, called "More" unless it is given another name. */
@Component({
  selector: 'app-title-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButton, MatIcon, MatMenu, MatMenuItem, MatMenuTrigger, RouterLink, TranslocoPipe],
  template: `
    <button matButton="outlined" type="button" [matMenuTriggerFor]="menu">
      {{ labelKey() | transloco }}
      <mat-icon svgIcon="arrow_drop_down" iconPositionEnd />
    </button>
    <mat-menu #menu="matMenu" xPosition="before">
      @for (a of actions(); track a.key) {
        @if (a.run) {
          <button mat-menu-item type="button" [disabled]="a.isDisabled" (click)="choose(a)">
            @if (a.icon; as icon) {
              <mat-icon [svgIcon]="icon" />
            }
            {{ a.labelKey | transloco }}
          </button>
        } @else if (a.submenu) {
          <button mat-menu-item type="button" [matMenuTriggerFor]="submenu">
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
                [disabled]="item.isDisabled"
                (click)="choose(item)"
              >
                {{ item.labelKey | transloco }}
              </button>
            }
          </mat-menu>
        } @else {
          <a mat-menu-item [routerLink]="a.link" [queryParams]="a.queryParams">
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
  private readonly trigger = viewChild.required(MatMenuTrigger);

  /** Its button gets the focus. */
  focus(): void {
    this.trigger().focus();
  }

  /** The menu closes first and gives the focus back to its button, where it returns to after a dialog. */
  protected choose(action: RunningAction): void {
    this.trigger().closeMenu();
    // A menu inside this one can take it when it closes.
    this.focus();
    action.run();
  }
}
