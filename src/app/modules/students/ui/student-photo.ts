import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { catchError, of, switchMap } from 'rxjs';
import { StudentsApi } from '../data-access/students.api';

/**
 * A student's photo, read through the API with the user's token (an <img src> cannot send it). `parent` reads the
 * Parent-area copy. Shows the initials when there is none.
 */
@Component({
  selector: 'app-student-photo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (url(); as u) {
      <img [src]="u" [alt]="alt()" [style.inline-size.px]="size()" [style.block-size.px]="size()" />
    } @else {
      <span
        class="initials"
        aria-hidden="true"
        [style.inline-size.px]="size()"
        [style.block-size.px]="size()"
        >{{ initials() }}</span
      >
    }
  `,
  styles: `
    img,
    .initials {
      border-radius: 50%;
      object-fit: cover;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: var(--color-primary-soft);
      color: var(--color-primary);
      font-weight: 700;
      flex: none;
    }
  `,
})
export class StudentPhoto {
  private readonly api = inject(StudentsApi);
  readonly studentId = input.required<string>();
  readonly hasPhoto = input(false);
  /** Changes to the photo bump this so it loads again. */
  readonly version = input(0);
  readonly name = input('');
  readonly alt = input('');
  readonly size = input(56);
  readonly parent = input(false);
  protected readonly url = signal<string | null>(null);

  constructor() {
    toObservable(this.version)
      .pipe(
        switchMap(() => {
          if (!this.hasPhoto()) return of(null);
          const request = this.parent()
            ? this.api.myChildPhoto(this.studentId())
            : this.api.photo(this.studentId());
          return request.pipe(catchError(() => of(null)));
        }),
      )
      .subscribe((blob) => this.show(blob));
    inject(DestroyRef).onDestroy(() => this.show(null));
  }

  protected initials(): string {
    return this.name()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0])
      .join('');
  }

  private show(blob: Blob | null): void {
    const old = this.url();
    if (old) URL.revokeObjectURL(old);
    this.url.set(blob ? URL.createObjectURL(blob) : null);
  }
}
