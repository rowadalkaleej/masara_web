import { Location } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Signal,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';
import { ApiError, BranchContextService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { EmptyState, ErrorKey } from '@shared';
import { Observable, Subscription } from 'rxjs';
import { StudentSearch } from './student-search';

/**
 * The student whose guardians a Supervisor writes to: the one that the page was opened for, or one who is searched. The API is asked about each before
 * the form shows, so the page says why nobody can be written to before anything is written. Create it in an injection context.
 */
export class StudentChoice<T> {
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private request: Subscription | null = null;

  readonly id = linkedSignal(() => this.openedFor());
  readonly loading = signal(false);
  readonly error = signal<ErrorKey | null>(null);

  /**
   * @param openedFor The student of the address. Without it, one is searched.
   * @param ask What the page needs to know of a student.
   * @param show The answer, or null while there is none.
   */
  constructor(
    readonly openedFor: Signal<string | undefined>,
    private readonly ask: (studentId: string) => Observable<T>,
    private readonly show: (answer: T | null) => void,
    private readonly errorKey: (error: ApiError) => ErrorKey,
  ) {
    effect(() => {
      const id = this.id();
      untracked(() => {
        this.error.set(null);
        this.show(null);
        this.read(id);
      });
    });
    inject(DestroyRef).onDestroy(() => this.request?.unsubscribe());
  }

  /** What is shown stays until the new answer is there. */
  readAgain(): void {
    this.read(this.id());
  }

  /** Back to where the page was opened from, or to the inbox when it was the first one. */
  leave(): void {
    if (this.router.lastSuccessfulNavigation()?.previousNavigation) this.location.back();
    else void this.router.navigate(['/conversations/inbox']);
  }

  private read(studentId: string | undefined): void {
    this.request?.unsubscribe();
    this.loading.set(!!studentId);
    if (!studentId) return;
    this.request = this.ask(studentId).subscribe({
      next: (answer) => {
        this.loading.set(false);
        this.show(answer);
      },
      error: (e: ApiError) => {
        this.loading.set(false);
        this.show(null);
        this.error.set(this.errorKey(e));
      },
    });
  }
}

/** The search of a student of the active branch, on a page that was opened for none. */
@Component({
  selector: 'app-student-chooser',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyState, StudentSearch, TranslocoPipe],
  template: `
    @if (!choice().openedFor()) {
      @if (branch; as b) {
        <div class="card">
          <app-student-search [branchId]="b.id" (chosen)="choice().id.set($event?.id)" />
        </div>
      } @else {
        <app-empty-state [title]="'conversations.inbox.noBranch' | transloco" />
      }
    }
  `,
  styles: `
    .card {
      margin-block-end: 16px;
    }
  `,
})
export class StudentChooser {
  readonly choice = input.required<Pick<StudentChoice<unknown>, 'id' | 'openedFor'>>();
  protected readonly branch = inject(BranchContextService).activeBranch();
}
