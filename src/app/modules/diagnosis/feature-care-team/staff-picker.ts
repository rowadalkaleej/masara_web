import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';
import { FormField, LoadFailed, Tag, WaitsDirective } from '@shared';
import {
  EMPTY,
  Observable,
  Subject,
  catchError,
  debounceTime,
  distinctUntilChanged,
  map,
  merge,
  startWith,
  switchMap,
} from 'rxjs';
import { CANDIDATES_MAX, CareTeamCandidate } from '../data-access/models';
import { DxNamePipe } from '../ui/diagnosis-ui';
import { SpecializationNames } from './specialization-names';

type Candidate = CareTeamCandidate & { isMember?: boolean };

/**
 * Searches the staff of the student's branch and chooses one of them. Staff who hold a required specialization come
 * first, apart from the others.
 */
@Component({
  selector: 'app-staff-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    ReactiveFormsModule,
    TranslocoPipe,
    DxNamePipe,
    FormField,
    LoadFailed,
    SpecializationNames,
    Tag,
    MatFormField,
    MatInput,
    MatButton,
    WaitsDirective,
  ],
  template: `
    <app-form-field
      [label]="'diagnosis.careTeam.add.search' | transloco"
      [for]="searchId()"
      [control]="search"
    >
      <mat-form-field>
        <input
          matInput
          [id]="searchId()"
          type="search"
          dir="auto"
          autocomplete="off"
          [formControl]="search"
        />
      </mat-form-field>
    </app-form-field>
    <div>
      @if (failed()) {
        <app-load-failed class="block" (retry)="again.next()" />
      } @else if (candidates(); as found) {
        @if (!offered().length) {
          <p class="muted" role="status">
            {{ 'diagnosis.careTeam.add.' + (matchingOnly() ? 'noMatching' : 'none') | transloco }}
          </p>
        } @else {
          @if (isGrouped()) {
            <section class="matching">
              <h3>{{ 'diagnosis.careTeam.add.matching' | transloco }}</h3>
              @if (matching().length) {
                <ng-container *ngTemplateOutlet="list; context: { $implicit: matching() }" />
              } @else {
                <p class="muted">{{ 'diagnosis.careTeam.add.noMatching' | transloco }}</p>
              }
            </section>
          }
          @if (others().length) {
            <section class="others">
              <h3>
                {{ 'diagnosis.careTeam.add.' + (isGrouped() ? 'others' : 'staff') | transloco }}
              </h3>
              @if (isGrouped()) {
                <p class="muted">{{ 'diagnosis.careTeam.add.othersHint' | transloco }}</p>
              }
              <ng-container *ngTemplateOutlet="list; context: { $implicit: others() }" />
            </section>
          }
        }
        @if (found.length >= max) {
          <p class="muted">{{ 'diagnosis.careTeam.add.limit' | transloco: { max } }}</p>
        }
      } @else {
        <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
      }
    </div>
    <ng-template #list let-people>
      <ul>
        @for (c of people; track c.user.id) {
          <li>
            <div class="who">
              <span class="name">{{ c.user | dxName }}</span>
              <app-specialization-names [specializations]="c.specializations" />
              @if (c.isMember) {
                <app-tag tone="information">{{
                  'diagnosis.sections.give.member' | transloco
                }}</app-tag>
              }
            </div>
            <button matButton="outlined" type="button" [appWaits]="busy()" (click)="chosen.emit(c)">
              {{ actionKey() | transloco }}
              <span class="cdk-visually-hidden">{{ c.user | dxName }}</span>
            </button>
          </li>
        }
      </ul>
    </ng-template>
  `,
  styles: `
    mat-form-field {
      inline-size: 100%;
    }
    .block {
      display: block;
      margin-block-start: 16px;
    }
    section {
      margin-block-start: 16px;
    }
    .matching + .others {
      padding-block-start: 16px;
      border-block-start: 1px solid var(--color-border);
    }
    h3 {
      margin: 0 0 4px;
      font-size: 14px;
      font-weight: 700;
    }
    section p {
      margin: 0;
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding-block: 8px;
    }
    .who {
      display: grid;
      justify-items: start;
      gap: 4px;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    .name {
      font-weight: 500;
    }
    li button {
      flex: none;
    }
  `,
})
export class StaffPicker implements OnInit {
  private readonly destroyRef = inject(DestroyRef);

  readonly searchId = input.required<string>();
  /** Asks the API for the staff with this in their name. */
  readonly find = input.required<(search: string) => Observable<Candidate[]>>();
  /** The button beside each person: a translation key. */
  readonly actionKey = input.required<string>();
  readonly busy = input(false);
  /** Offers nobody who does not match. */
  readonly matchingOnly = input(false);
  /**
   * Whether something is required, so that staff can match it or be outside specialization. Null when it is not known:
   * then somebody has to match.
   */
  readonly hasRequired = input<boolean | null>(null);
  /** The id of someone who is not offered: they have it already. */
  readonly except = input<string | null>(null);
  readonly chosen = output<Candidate>();

  protected readonly max = CANDIDATES_MAX;
  protected readonly search = new FormControl('', { nonNullable: true });
  protected readonly again = new Subject<void>();
  protected readonly failed = signal(false);

  /** What the API found, null until its first answer. */
  protected readonly candidates = signal<Candidate[] | null>(null);
  private readonly offerable = computed(() =>
    (this.candidates() ?? []).filter((c) => c.user.id !== this.except()),
  );
  protected readonly matching = computed(() => this.offerable().filter((c) => c.matches));
  protected readonly others = computed(() =>
    this.matchingOnly() ? [] : this.offerable().filter((c) => !c.matches),
  );
  protected readonly offered = computed(() => [...this.matching(), ...this.others()]);
  protected readonly isGrouped = computed(() => this.hasRequired() ?? this.matching().length > 0);

  ngOnInit(): void {
    const typed = this.search.valueChanges.pipe(
      debounceTime(250),
      map((text) => text.trim()),
      startWith(''),
      distinctUntilChanged(),
    );
    merge(typed, this.again.pipe(map(() => this.search.value.trim())))
      .pipe(
        switchMap((search) => {
          this.failed.set(false);
          return this.find()(search).pipe(
            catchError(() => {
              this.failed.set(true);
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((found) => this.candidates.set(found));
  }
}
