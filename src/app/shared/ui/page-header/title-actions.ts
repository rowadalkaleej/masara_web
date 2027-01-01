import { BreakpointObserver } from '@angular/cdk/layout';
import {
  ChangeDetectionStrategy,
  Component,
  Signal,
  computed,
  inject,
  input,
  linkedSignal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { map } from 'rxjs';
import { WaitsDirective } from '../../directives/waits.directive';
import { keepFocus } from './title-focus';
import { BarAction, MenuAction, TitleMenu } from './title-menu';

/** Where a row of a list becomes a card too. */
const PHONE = '(max-width: 639.98px)';

/** Whether the screen is as narrow as that of a phone. Call it in an injection context. */
function onPhone(): Signal<boolean> {
  return toSignal(
    inject(BreakpointObserver)
      .observe(PHONE)
      .pipe(map(({ matches }) => matches)),
    { initialValue: false },
  );
}

/**
 * The buttons of a title bar, on one row: `<app-title-actions actions [inBar]="…" />` in an `app-page-header`. What finds no room there is in
 * the menu "More". A phone has room for one beside it: the main one, or else the first. The page says what this person may do.
 */
@Component({
  selector: 'app-title-actions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButton, MatIcon, TitleMenu, RouterLink, TranslocoPipe, WaitsDirective],
  template: `
    @for (a of buttons(); track a.key) {
      @if (a.run) {
        <button
          [matButton]="a.isMain ? 'filled' : 'outlined'"
          type="button"
          [class]="a.key"
          [attr.data-action]="a.key"
          [appWaits]="!!a.waits"
          [notNow]="a.notNow ?? false"
          (click)="a.run()"
        >
          @if (a.icon; as icon) {
            <mat-icon [svgIcon]="icon" />
          }
          {{ a.labelKey | transloco }}
        </button>
      } @else {
        <a
          [matButton]="a.isMain ? 'filled' : 'outlined'"
          [class]="a.key"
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
    @if (menu().length) {
      <app-title-menu [actions]="menu()" [labelKey]="menuLabelKey()" />
    }
  `,
})
export class TitleActions {
  /** What has a button there while there is room, in this order. */
  readonly inBar = input.required<readonly BarAction[]>();
  /** What is always in the menu, after what finds no room. */
  readonly inMenu = input<readonly MenuAction[]>([]);
  /** Translation key of the name that the menu has while it holds nothing else. With what finds no room it is "More". */
  readonly inMenuLabelKey = input('common.more');
  /** The keys of those that find no room, in the order of the menu, where that is not the order of the bar. */
  readonly menuOrder = input<readonly string[]>([]);
  /** How many have room on a wide screen. */
  readonly room = input(Infinity);
  /** The key of the one that stays beside the menu on a phone, where that is not the main one or else the first. */
  readonly stays = input<string>();
  /** So many have room on a phone when there is nothing for the menu. */
  readonly roomOnPhone = input(1);

  private readonly titleMenu = viewChild(TitleMenu);
  private readonly staying = computed<BarAction | undefined>(() => {
    const all = this.inBar();
    const named = all.find(({ key }) => key === this.stays());
    return named ?? all.find(({ isMain }) => isMain) ?? all[0];
  });
  /** An open menu stays until it is closed, with the bar as it is. */
  private readonly isMenuOpen = computed(() => this.titleMenu()?.isOpen() ?? false);
  private readonly isNarrow = onPhone();
  private readonly isPhone = linkedSignal<{ now: boolean; stays: boolean }, boolean>({
    source: () => ({ now: this.isNarrow(), stays: this.isMenuOpen() }),
    computation: ({ now, stays }, before) => (stays && before ? before.value : now),
  });
  protected readonly buttons = computed(() => {
    const all = this.inBar();
    if (!this.isPhone()) return all.slice(0, this.room());
    const isEnough = all.length <= this.roomOnPhone() && !this.inMenu().length;
    if (isEnough && !this.isMenuOpen()) return all;
    return all.filter((a) => a === this.staying());
  });
  protected readonly menu = computed<MenuAction[]>(() => {
    const order = this.menuOrder();
    const withoutRoom = this.inBar()
      .filter((a) => !this.buttons().includes(a))
      .sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))
      .map((a) => ({ ...a, icon: a.menuIcon ?? a.icon }));
    return [...withoutRoom, ...this.inMenu()];
  });
  protected readonly menuLabelKey = computed(() =>
    this.menu().length > this.inMenu().length ? 'common.more' : this.inMenuLabelKey(),
  );

  constructor() {
    const { buttons, menu, titleMenu, staying } = this;
    keepFocus({ buttons, menu, titleMenu, staying });
  }
}
