import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { ApiError } from '@core';
import { firstValueFrom } from 'rxjs';
import { ErasureApi } from '../data-access/erasure.api';
import {
  EndedPeriodItem,
  ErasedStudent,
  ErasurePart,
  ErasureRequestItem,
} from '../data-access/erasure.models';
import { isUnanswered, refusalKey } from '../ui/erasure-ui';

/** The name comes from what was on the page: after the erasure the API may not know it any more. */
export interface Erased extends ErasedStudent {
  fullNameAr: string;
  fullNameEn: string | null;
}

export interface ErasureRun {
  total: number;
  done: number;
  erased: number;
  refused: { student: EndedPeriodItem; reasonKey: string }[];
  /** No answer came, so nobody knows whether they were erased. */
  unknown: EndedPeriodItem[];
  /** Left out after the run had to stop. */
  notReached: number;
  running: boolean;
}

/** After these every other request would fail too: no connection, no session, no permission, no service. */
const STOPS = [0, 401, 403, 502, 503, 504];

/** What must outlive a change of tab on the erasure page: who received erased data, and the run through the ended periods. */
@Injectable()
export class ErasureStore {
  private readonly api = inject(ErasureApi);
  private isLeft = false;

  /** Held here only. Gone when the administrator says so, or leaves. */
  readonly erased = signal<readonly Erased[]>([]);
  readonly run = signal<ErasureRun | null>(null);
  readonly running = computed(() => !!this.run()?.running);
  private readonly approving = signal(false);
  /** An answer is still to come, with who received the data. */
  readonly erasing = computed(() => this.running() || this.approving());

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.isLeft = true));
  }

  /** Approves a request, which erases the student. Rejects with the `ApiError` when it was refused, or nothing came back. */
  async approve(
    request: ErasureRequestItem,
    body: { parts: ErasurePart[]; tell: boolean; note: string | null },
  ): Promise<void> {
    this.approving.set(true);
    try {
      const { erased } = await firstValueFrom(this.api.approve(request.id, body));
      this.add(erased, request.studentNameAr ?? '', request.studentNameEn);
    } finally {
      this.approving.set(false);
    }
  }

  forget(): void {
    this.erased.set([]);
  }

  /** One request for each student, one after the other. Whoever is not reached stays on the list. */
  async erase(students: readonly EndedPeriodItem[]): Promise<void> {
    if (this.running()) return;
    this.run.set({
      total: students.length,
      done: 0,
      erased: 0,
      refused: [],
      unknown: [],
      notReached: 0,
      running: true,
    });
    for (const [i, student] of students.entries()) {
      if (this.isLeft) return;
      try {
        const erased = await firstValueFrom(this.api.erase(student.studentId, student.parts));
        this.add(erased, student.nameAr, student.nameEn);
        this.change((run) => ({ done: run.done + 1, erased: run.erased + 1 }));
      } catch (e) {
        const error = e as ApiError;
        this.change(({ done, refused, unknown }) =>
          isUnanswered(error)
            ? { done: done + 1, unknown: [...unknown, student] }
            : { done: done + 1, refused: [...refused, { student, reasonKey: refusalKey(error) }] },
        );
        if (STOPS.includes(error.status)) {
          this.change(() => ({ notReached: students.length - i - 1 }));
          break;
        }
      }
    }
    this.change(() => ({ running: false }));
  }

  private add(erased: ErasedStudent, fullNameAr: string, fullNameEn: string | null): void {
    this.erased.update((all) => [...all, { ...erased, fullNameAr, fullNameEn }]);
  }

  private change(part: (run: ErasureRun) => Partial<ErasureRun>): void {
    this.run.update((run) => run && { ...run, ...part(run) });
  }
}
