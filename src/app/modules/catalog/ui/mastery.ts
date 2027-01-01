import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl } from '@angular/forms';
import { LanguageService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';

export interface MasteryCriteria {
  text?: { ar?: string; en?: string };
  methodId?: string;
  target?: Record<string, unknown>;
}

/** A skill's suggested mastery criteria (FR-SEC-073) in both languages. */
@Component({
  selector: 'app-mastery-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe],
  template: `
    <div class="pair">
      <textarea
        rows="2"
        dir="rtl"
        lang="ar"
        id="attr-mastery"
        [value]="ar()"
        (input)="setText('ar', $any($event.target).value)"
        [placeholder]="'catalog.skills.masteryPlaceholderAr' | transloco"
        [attr.aria-label]="
          ('catalog.fields.mastery' | transloco) + ' · ' + ('definitions.lang.ar' | transloco)
        "
      ></textarea>
      <textarea
        rows="2"
        dir="ltr"
        lang="en"
        [value]="en()"
        (input)="setText('en', $any($event.target).value)"
        [placeholder]="'catalog.skills.masteryPlaceholderEn' | transloco"
        [attr.aria-label]="
          ('catalog.fields.mastery' | transloco) + ' · ' + ('definitions.lang.en' | transloco)
        "
      ></textarea>
    </div>
  `,
  styles: `
    .pair {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    textarea {
      box-sizing: border-box;
      inline-size: 100%;
      padding: 8px;
      border: 1px solid var(--color-border-strong);
      border-radius: 4px;
      font: inherit;
    }
    @media (max-width: 768px) {
      .pair {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class MasteryField implements OnInit {
  readonly control = input.required<AbstractControl>();
  /** Passed by the definition form to every custom field; unused here. */
  readonly field = input<unknown>();
  readonly form = input<unknown>();
  private readonly destroyRef = inject(DestroyRef);
  protected readonly ar = signal('');
  protected readonly en = signal('');
  private rest: MasteryCriteria = {};

  ngOnInit(): void {
    const show = (v: unknown) => {
      const m = (v ?? {}) as MasteryCriteria;
      this.rest = m;
      this.ar.set(m.text?.ar ?? '');
      this.en.set(m.text?.en ?? '');
    };
    show(this.control().value);
    this.control()
      .valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((v) => {
        if (v !== this.last) show(v);
      });
  }

  private last: unknown;

  protected setText(lang: 'ar' | 'en', value: string): void {
    (lang === 'ar' ? this.ar : this.en).set(value);
    const text: Record<string, string> = {};
    if (this.ar().trim()) text['ar'] = this.ar().trim();
    if (this.en().trim()) text['en'] = this.en().trim();
    const { text: _old, ...others } = this.rest;
    void _old;
    this.last = Object.keys(text).length
      ? { ...others, text }
      : Object.keys(others).length
        ? others
        : null;
    this.control().setValue(this.last);
    this.control().markAsDirty();
  }
}

/** Mastery criteria in the reader's language. */
@Component({
  selector: 'app-mastery-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `{{ text() }}`,
})
export class MasteryView {
  private readonly language = inject(LanguageService);
  readonly value = input<MasteryCriteria | null>(null);
  protected text(): string {
    const t = this.value()?.text ?? {};
    return (this.language.code() === 'ar' ? (t.ar ?? t.en) : (t.en ?? t.ar)) ?? '—';
  }
}
