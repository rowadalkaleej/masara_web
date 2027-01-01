import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  FormField,
  LoadFailed,
  Loaded,
  Tag,
  WaitsDirective,
  typedIn,
  TextLangDirective,
} from '@shared';
import { Observable } from 'rxjs';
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
    TextLangDirective,
  ],
  template: `
    <app-form-field
      [label]="'diagnosis.careTeam.add.search' | transloco"
      [for]="searchId()"
      [control]="search"
    >
      <mat-form-field>
        <input
          #input
          matInput
          [id]="searchId()"
          type="search"
          dir="auto"
          autocomplete="off"
          [formControl]="search"
          (input)="keepHeight(list)"
        />
      </mat-form-field>
    </app-form-field>
    <div #list class="list" [style.min-block-size]="height()">
      @if (candidates.failed()) {
        <app-load-failed class="block" (retry)="input.focus(); candidates.reload()" />
      } @else if (candidates.value(); as found) {
        @if (!offered().length) {
          <p class="muted" role="status">
            {{ 'diagnosis.careTeam.add.' + (matchingOnly() ? 'noMatching' : 'none') | transloco }}
          </p>
        } @else {
          @if (isGrouped()) {
            <section class="matching">
              <h3>{{ 'diagnosis.careTeam.add.matching' | transloco }}</h3>
              @if (matching().length) {
                <ng-container *ngTemplateOutlet="people; context: { $implicit: matching() }" />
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
              <ng-container *ngTemplateOutlet="people; context: { $implicit: others() }" />
            </section>
          }
        }
        @if (found.length >= max) {
          <p class="muted">{{ 'diagnosis.careTeam.add.limit' | transloco: { max } }}</p>
        }
      } @else {
        <p class="muted" role="status">{{ 'common.searching' | transloco }}</p>
      }
    </div>
    <ng-template #people let-staff>
      <ul>
        @for (c of staff; track c.user.id) {
          <li>
            <div class="who">
              <span class="name"
                ><bdi>{{ c.user | dxName }}</bdi></span
              >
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
    /* Its height counts the margins of what is in it. */
    .list {
      display: flow-root;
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
export class StaffPicker {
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
  protected readonly candidates = Loaded.search(typedIn(this.search), (text) => this.find()(text));
  /** The height that the list has had. It keeps it while it searches, so that the dialog and its field stay where they are. */
  protected readonly height = signal<string | null>(null);
  private readonly offerable = computed(() =>
    (this.candidates.value() ?? []).filter((c) => c.user.id !== this.except()),
  );
  protected readonly matching = computed(() => this.offerable().filter((c) => c.matches));
  protected readonly others = computed(() =>
    this.matchingOnly() ? [] : this.offerable().filter((c) => !c.matches),
  );
  protected readonly offered = computed(() => [...this.matching(), ...this.others()]);
  protected readonly isGrouped = computed(() => this.hasRequired() ?? this.matching().length > 0);

  protected keepHeight(list: HTMLElement): void {
    // `offsetHeight` is rounded, and the dialog would move by a part of a pixel.
    this.height.set(getComputedStyle(list).blockSize);
  }
}
