import { BreakpointObserver } from '@angular/cdk/layout';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  Signal,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { map } from 'rxjs';
import { BarAction, MenuAction, TitleMenu } from './title-menu';

/** Where a row of a list becomes a card too. */
const PHONE = '(max-width: 639.98px)';

/** Whether the screen is as narrow as that of a phone. Call it in an injection context. */
export function onPhone(): Signal<boolean> {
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
  imports: [MatButton, MatIcon, TitleMenu, RouterLink, TranslocoPipe],
  template: `
    @for (a of buttons(); track a.key) {
      @if (a.run) {
        <button
          [matButton]="a.isMain ? 'filled' : 'outlined'"
          type="button"
          [class]="a.key"
          [disabled]="a.isDisabled"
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
      <app-title-menu [actions]="menu()" />
    }
  `,
})
export class TitleActions {
  /** What has a button there while there is room, in this order. */
  readonly inBar = input.required<readonly BarAction[]>();
  /** What is always in the menu, after what finds no room. */
  readonly inMenu = input<readonly MenuAction[]>([]);
  /** How many have room on a wide screen. */
  readonly room = input(Infinity);
  /** The key of the one that stays beside the menu on a phone, where that is not the main one or else the first. */
  readonly stays = input<string>();
  /** So many have room on a phone when there is nothing for the menu. */
  readonly roomOnPhone = input(1);

  private readonly isPhone = onPhone();
  protected readonly buttons = computed(() => {
    const all = this.inBar();
    if (!this.isPhone()) return all.slice(0, this.room());
    if (all.length <= this.roomOnPhone() && !this.inMenu().length) return all;
    const named = all.find(({ key }) => key === this.stays());
    const stays = named ?? all.find(({ isMain }) => isMain) ?? all[0];
    return all.filter((a) => a === stays);
  });
  protected readonly menu = computed<MenuAction[]>(() => [
    ...this.inBar().filter((a) => !this.buttons().includes(a)),
    ...this.inMenu(),
  ]);

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const injector = inject(Injector);
    // What was chosen in the menu can leave nothing there. Then the menu goes away with the focus, and the button beside it takes it.
    effect(() => {
      const hasMenu = this.menu().length > 0;
      const menu = host.querySelector('app-title-menu');
      if (hasMenu || !menu?.contains(document.activeElement)) return;
      afterNextRender(() => (host.lastElementChild as HTMLElement | null)?.focus(), { injector });
    });
  }
}
