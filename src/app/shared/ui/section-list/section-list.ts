import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Directive,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/** A section is read once its title is in the upper third of the window. */
const READING_LINE = 1 / 3;
/** In pixels, around an entry. */
const RING = 4;

/**
 * A long page with the list of its sections beside it. Each title with `appSectionTitle` inside is a section, also one in a card
 * of its own, so the list has what the page has, in its order. What is marked `before` stands above the list.
 */
@Component({
  selector: 'app-section-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe],
  template: `
    <div class="layout">
      <div class="side">
        <ng-content select="[before]" />
        <nav #list [attr.aria-label]="'common.sections' | transloco">
          @for (section of sections(); track section) {
            <button
              type="button"
              [attr.aria-current]="section === current() ? 'true' : null"
              (click)="jumpTo(section)"
            >
              {{ section.label() }}
            </button>
          }
        </nav>
      </div>
      <div class="content"><ng-content /></div>
    </div>
  `,
  styles: `
    /* The room of the page decides, not the window: the menus beside it take some. */
    :host {
      display: block;
      container-type: inline-size;
    }
    /* A title that is jumped to stands below the edge of its card, and below the row on a phone. */
    .content {
      --section-list-room: 40px;
      min-inline-size: 0;
    }
    .side {
      position: sticky;
      inset-block-start: 16px;
      display: flex;
      flex-direction: column;
      gap: 16px;
      max-block-size: calc(100vh - 32px);
    }
    nav {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-block-size: 0;
      overflow: auto;
      /* Room for the ring of the focus, which would be cut off. */
      padding: 4px;
    }
    button {
      flex: none;
      min-block-size: 36px;
      padding: 4px 12px;
      border: 0;
      border-radius: var(--radius-sm);
      background: none;
      color: var(--color-text);
      font: inherit;
      text-align: start;
      cursor: pointer;
    }
    button:hover {
      background: var(--color-surface);
    }
    button[aria-current] {
      background: var(--color-primary-soft);
      color: var(--color-primary-ink);
      font-weight: 700;
    }
    @container (min-width: 760px) {
      .layout {
        display: grid;
        grid-template-columns: 13rem minmax(0, 1fr);
        gap: 16px;
        align-items: start;
      }
    }
    @container (max-width: 759.98px) {
      /* The row sticks for as long as the page is, not for as long as the box around it. */
      .side {
        display: contents;
      }
      nav {
        position: sticky;
        inset-block-start: 0;
        z-index: 2;
        flex-direction: row;
        gap: 8px;
        margin-block-end: 12px;
        padding-block: 8px;
        background: var(--color-bg);
      }
      .content {
        --section-list-room: 88px;
      }
      button {
        min-block-size: 40px;
        border: 1px solid var(--color-border-strong);
        background: var(--color-surface);
        white-space: nowrap;
      }
    }
    @media print {
      .layout {
        display: block;
      }
      .side,
      nav {
        display: none;
      }
    }
  `,
})
export class SectionList {
  private readonly window = inject(DOCUMENT).defaultView!;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  private readonly known = signal<readonly SectionTitle[]>([]);
  /** In the order of the page. */
  protected readonly sections = signal<readonly SectionTitle[]>([]);

  private readonly read = signal<SectionTitle | undefined>(undefined);
  /** The next scroll brings that title into view, wherever it can stand. It says nothing about what is read. */
  private isLed = false;
  /** The one that is read: the first until the page is scrolled. */
  protected readonly current = computed(() => {
    const read = this.read();
    return read && this.sections().includes(read) ? read : this.sections()[0];
  });

  constructor() {
    const { document } = this.window;
    // Not listeners of the template: each scroll would check the whole page again.
    const follow = () => this.follow();
    document.addEventListener('scroll', follow, { passive: true });
    this.window.addEventListener('resize', follow);
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('scroll', follow);
      this.window.removeEventListener('resize', follow);
    });
    // Only a drawn page has an order.
    afterRenderEffect(() => {
      const isAfter = (a: SectionTitle, b: SectionTitle) =>
        a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_PRECEDING;
      this.sections.set([...this.known()].sort((a, b) => (isAfter(a, b) ? 1 : -1)));
    });
    afterRenderEffect(() => {
      this.current();
      this.reveal();
    });
  }

  private follow(): void {
    // In a tab that is not open, every title seems to stand at the top.
    if (!this.host.isConnected) return;
    if (this.isLed) {
      this.isLed = false;
      return;
    }
    const { scrollY, innerHeight, document } = this.window;
    const isAtEnd =
      scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 1;
    const line = innerHeight * READING_LINE;
    this.read.set(
      isAtEnd
        ? this.sections().at(-1)
        : this.sections()
            .filter(({ element }) => element.getBoundingClientRect().top <= line)
            .at(-1),
    );
  }

  /** The list can be longer than its room: the entry of the current section stays in sight. */
  private reveal(): void {
    const list = this.list().nativeElement;
    const entry = list.querySelector('[aria-current]')?.getBoundingClientRect();
    if (!entry) return;
    const box = list.getBoundingClientRect();
    list.scrollLeft += outside(entry.left, entry.right, box.left, box.right);
    list.scrollTop += outside(entry.top, entry.bottom, box.top, box.bottom);
  }

  /** The focus came to the title of a section, from the list or from a link elsewhere on the page. */
  arrive(section: SectionTitle): void {
    this.isLed = true;
    this.read.set(section);
  }

  protected jumpTo(section: SectionTitle): void {
    section.element.focus({ preventScroll: true });
    section.element.scrollIntoView?.({ block: 'start' });
  }

  add(section: SectionTitle): void {
    this.known.update((known) => [...known, section]);
  }

  remove(section: SectionTitle): void {
    this.known.update((known) => known.filter((other) => other !== section));
  }
}

/**
 * How far an entry stands outside the box of the list, in one direction: less than 0 before its start, more than 0 after its end.
 * It keeps room for the ring of the focus.
 */
const outside = (from: number, to: number, start: number, end: number): number =>
  Math.min(0, from - RING - start) || Math.max(0, to + RING - end);

/** The title of a section, with its name in the list. Without a list around it, it is a title like any other. */
@Directive({
  selector: '[appSectionTitle]',
  host: {
    tabindex: '-1',
    '[style.scroll-margin-block-start]': "list ? 'var(--section-list-room)' : null",
    '(focus)': 'list?.arrive(this)',
  },
})
export class SectionTitle {
  readonly label = input.required<string>({ alias: 'appSectionTitle' });
  protected readonly list = inject(SectionList, { optional: true });
  readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    this.list?.add(this);
    inject(DestroyRef).onDestroy(() => this.list?.remove(this));
  }
}
