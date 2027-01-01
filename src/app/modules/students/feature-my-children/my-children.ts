import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  viewChildren,
} from '@angular/core';
import { MatTab, MatTabContent, MatTabGroup } from '@angular/material/tabs';
import { RouterLink } from '@angular/router';
import { MY_CHILD_CARDS } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AppDatePipe,
  EmptyState,
  HasUnsavedChanges,
  HijriPipe,
  LoadFailed,
  Loaded,
  PageHeader,
  Skeleton,
  TextLangDirective,
  LocalPairPipe,
} from '@shared';
import { answered } from '../data-access/answer';
import { FamilyDetails, MyChildDetails } from '../data-access/models';
import { StudentsApi } from '../data-access/students.api';
import { GuardianCard } from '../feature-students/file-tabs';
import { ExtensionOutlet } from '../ui/extension-outlet';
import { ResultsView } from '../ui/results-view';
import { StatusTag } from '../ui/status-tag';
import { StudentPhoto } from '../ui/student-photo';
import { StudentNamePipe, addressLine } from '../ui/student-ui';

/** The Parent's home: a card per child (photo, name, grade, group, branch). Only their own children (S7). */
@Component({
  selector: 'app-my-children',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    PageHeader,
    EmptyState,
    LoadFailed,
    Skeleton,
    StudentPhoto,
    StudentNamePipe,
    LocalPairPipe,
    TextLangDirective,
  ],
  template: `
    <app-page-header
      [title]="'students.myChildren.title' | transloco"
      [subtitle]="'students.myChildren.subtitle' | transloco"
    />
    @if (children.failed()) {
      <app-load-failed (retry)="children.reload()" />
    } @else if (children.value(); as list) {
      <ul class="cards">
        @for (c of list; track c.studentId) {
          <li>
            <a class="card child" [routerLink]="c.studentId">
              <app-student-photo
                [studentId]="c.studentId"
                [hasPhoto]="c.hasPhoto"
                [parent]="true"
                [name]="c.fullNameAr"
                [size]="64"
              />
              <span class="text">
                <strong
                  ><bdi>{{ c | studentName }}</bdi></strong
                >
                <span class="muted"
                  ><bdi>{{ c | localPair: 'grade' }}</bdi> ·
                  <bdi>{{ c | localPair: 'group' }}</bdi></span
                >
                <span class="muted"
                  ><bdi>{{ c | localPair: 'branch' }}</bdi></span
                >
                <span
                  ><bdi dir="ltr" class="mono">{{ c.studentNumber }}</bdi></span
                >
              </span>
            </a>
          </li>
        }
      </ul>
      @if (!list.length) {
        <app-empty-state [title]="'students.myChildren.empty' | transloco" />
      }
    } @else {
      <app-skeleton kind="list" />
    }
  `,
  styles: `
    .cards {
      list-style: none;
      padding: 0;
      margin: 0;
      display: grid;
      gap: 16px;
      grid-template-columns: repeat(auto-fill, minmax(18rem, 1fr));
    }
    .child {
      display: flex;
      gap: 12px;
      align-items: center;
      text-decoration: none;
      color: inherit;
    }
    .child:hover {
      border-color: var(--color-primary);
    }
    .text {
      display: grid;
      gap: 2px;
    }
  `,
})
export class MyChildren {
  private readonly api = inject(StudentsApi);
  protected readonly children = Loaded.now(() => this.api.myChildren());
}

/** A child's file for the parent (S7): Personal, Family, Enrolment and Grades (published only), read-only. */
@Component({
  selector: 'app-my-child',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslocoPipe,
    PageHeader,
    AppDatePipe,
    HijriPipe,
    StudentNamePipe,
    LocalPairPipe,
    StatusTag,
    StudentPhoto,
    GuardianCard,
    LoadFailed,
    Skeleton,
    ResultsView,
    MatTabGroup,
    MatTab,
    MatTabContent,
    ExtensionOutlet,
    TextLangDirective,
  ],
  template: `
    @if (!child()) {
      <app-page-header [title]="'students.myChildren.title' | transloco" />
      @if (missing()) {
        <div class="card">
          <p>{{ 'students.myChildren.notFound' | transloco }}</p>
          <a routerLink="/my-children">{{ 'students.myChildren.title' | transloco }}</a>
        </div>
      } @else if (file.failed()) {
        <app-load-failed (retry)="file.reload()" />
      } @else {
        <app-skeleton kind="form" />
      }
    }
    @if (child(); as d) {
      <app-page-header
        [title]="d.student | studentName"
        [subtitle]="d.student.studentNumber"
        [above]="[{ labelKey: 'nav.myChildren', link: '/my-children' }]"
      />
      <section class="card hero">
        <app-student-photo
          [studentId]="d.student.id"
          [hasPhoto]="d.student.hasPhoto"
          [parent]="true"
          [name]="d.student.fullNameAr"
          [size]="72"
        />
        <div>
          <strong
            ><bdi>{{ d.student.fullNameAr }}</bdi></strong
          >
          @if (d.student.fullNameEn) {
            <div dir="ltr">
              <bdi>{{ d.student.fullNameEn }}</bdi>
            </div>
          }
        </div>
      </section>
      <mat-tab-group>
        <mat-tab [label]="'students.tabs.personal' | transloco">
          <dl class="card fields">
            <dt>{{ 'students.fields.dateOfBirth' | transloco }}</dt>
            <dd>{{ d.student.dateOfBirth | appDate }} · {{ d.student.dateOfBirth | hijri }}</dd>
            <dt>{{ 'students.fields.gender' | transloco }}</dt>
            <dd>
              {{ (d.student.gender === 'Male' ? 'profile.male' : 'profile.female') | transloco }}
            </dd>
            <dt>{{ 'students.fields.idNumber' | transloco }}</dt>
            <dd>
              <bdi dir="ltr">{{ d.student.idNumber }}</bdi>
            </dd>
            <dt>{{ 'students.fields.primaryLanguage' | transloco }}</dt>
            <dd>
              {{
                d.student.primaryLanguage
                  ? ('students.languages.' + d.student.primaryLanguage | transloco)
                  : '—'
              }}
            </dd>
            <dt>{{ 'students.sections.address' | transloco }}</dt>
            <dd>
              <bdi>{{ line(d) }}</bdi>
            </dd>
          </dl>
        </mat-tab>
        <mat-tab [label]="'students.tabs.family' | transloco">
          <div class="tab has-gap">
            @if (d.family; as f) {
              <dl class="card fields">
                <dt>{{ 'students.family.cardNumber' | transloco }}</dt>
                <dd>
                  <bdi dir="ltr">{{ f.familyCardNumber ?? '—' }}</bdi>
                </dd>
                <dt>{{ 'students.family.membersCount' | transloco }}</dt>
                <dd>{{ f.membersCount ?? '—' }}</dd>
                <dt>{{ 'students.family.sonsCount' | transloco }}</dt>
                <dd>{{ f.sonsCount ?? '—' }}</dd>
                <dt>{{ 'students.family.daughtersCount' | transloco }}</dt>
                <dd>{{ f.daughtersCount ?? '—' }}</dd>
                <dt>{{ 'students.family.housingType' | transloco }}</dt>
                <dd>
                  <bdi>{{ f.housingType ?? '—' }}</bdi>
                </dd>
                <dt>{{ 'students.family.address' | transloco }}</dt>
                <dd>
                  <bdi>{{ familyLine(f) }}</bdi>
                </dd>
              </dl>
            }
            @for (g of d.guardians; track g.userId) {
              <section class="card"><app-guardian-card [g]="g" /></section>
            }
            <section class="card">
              <h2 class="card-title">{{ 'students.tabs.siblings' | transloco }}</h2>
              <ul class="plain">
                @for (s of d.siblings; track s.studentId) {
                  <li>
                    <span>
                      <bdi>{{ s | studentName }}</bdi> ·
                      {{ 'students.relations.' + s.relation | transloco }}
                    </span>
                  </li>
                } @empty {
                  <li class="muted">{{ 'students.siblings.none' | transloco }}</li>
                }
              </ul>
            </section>
          </div>
        </mat-tab>
        <mat-tab [label]="'students.tabs.enrolment' | transloco">
          <ul class="card plain">
            @for (e of d.enrolments; track e.id) {
              <li>
                <strong
                  ><bdi>{{ e | localPair: 'grade' }}</bdi> ·
                  <bdi>{{ e | localPair: 'group' }}</bdi></strong
                >
                <app-status-tag [status]="e.status" />
                <span class="muted"
                  ><bdi>{{ e | localPair: 'branch' }}</bdi> ·
                  <bdi>{{ e | localPair: 'startTerm' }}</bdi></span
                >
              </li>
            } @empty {
              <li class="muted">{{ 'students.enrolment.none' | transloco }}</li>
            }
          </ul>
        </mat-tab>
        <mat-tab [label]="'students.tabs.grades' | transloco">
          <ng-template matTabContent>
            <div class="tab has-gap grades">
              <p class="muted">{{ 'students.myChildren.publishedOnly' | transloco }}</p>
              @if (results.value(); as known) {
                <app-results-view [results]="known" [showStatus]="false" />
              } @else if (results.failed()) {
                <app-load-failed (retry)="results.reload()" />
              } @else {
                <app-skeleton kind="list" />
              }
            </div>
          </ng-template>
        </mat-tab>
      </mat-tab-group>
      <div class="extra">
        @for (c of cards; track $index) {
          <app-extension-outlet [load]="c.load" [scope]="c.scope" [studentId]="d.student.id" />
        }
      </div>
    }
  `,
  styles: `
    .hero {
      display: flex;
      gap: 16px;
      align-items: center;
      margin-block-end: 12px;
    }
    .extra {
      display: grid;
      gap: 16px;
      margin-block-start: 16px;
    }
    .tab {
      padding-block-end: 16px;
      display: grid;
      gap: 12px;
    }
    .fields {
      display: grid;
      grid-template-columns: minmax(8rem, 12rem) 1fr;
      gap: 8px 12px;
      margin-block: 0 16px;
    }
    dt {
      font-weight: 600;
    }
    dd {
      margin: 0;
    }
    .plain {
      list-style: none;
      padding: 0;
      display: grid;
      gap: 8px;
      margin-block: 0 16px;
    }
    .plain li {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      align-items: center;
    }
  `,
})
export class MyChild implements HasUnsavedChanges {
  private readonly api = inject(StudentsApi);
  /** Cards other modules contribute. */
  protected readonly cards = (inject(MY_CHILD_CARDS, { optional: true }) ?? []).flat();
  private readonly outlets = viewChildren(ExtensionOutlet);
  readonly id = input.required<string>();
  protected readonly file = Loaded.following(
    () => answered(this.api.myChild(this.id()), 404),
    this.id,
  );
  protected readonly child = computed(() => this.file.value()?.given ?? null);
  protected readonly missing = computed(() => this.file.value()?.given === null);
  protected readonly results = Loaded.following(() => this.api.myChildResults(this.id()));

  hasUnsavedChanges(): boolean {
    return this.outlets().some((o) => o.hasUnsavedChanges());
  }

  protected line(d: MyChildDetails): string {
    return addressLine(d.student.address);
  }

  protected familyLine(f: FamilyDetails): string {
    return addressLine(f.address) || '—';
  }
}
