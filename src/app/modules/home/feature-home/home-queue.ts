import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageService, QUESTIONS_FRAGMENT } from '@core';
import { AppDatePipe, EmptyState } from '@shared';
import { HomeData } from '../data-access/models';
import { HomeTask, TaskGroupKey, groupTasks } from '../data-access/tasks';
import { TaskRow } from '../ui/task-row';
import { CareTeamStudentsCard } from './care-team-students';

const GROUP_ICONS: Record<TaskGroupKey, string> = {
  late: 'error',
  today: 'event',
  week: 'calendar_month',
  later: 'calendar_month',
};

function byChild<T extends { studentId: string }>(items: readonly T[]): Map<string, T[]> {
  const found = new Map<string, T[]>();
  for (const item of items) found.set(item.studentId, [...(found.get(item.studentId) ?? []), item]);
  return found;
}

/**
 * Option D3 (role dashboards): "what needs me" first, grouped late / today / this week / later, each row with the one
 * button that opens the right screen; on the side a student search, the user's students and a few plain numbers.
 * Parents get the same list with their children on the side.
 */
@Component({
  selector: 'app-home-queue',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    RouterLink,
    FormsModule,
    MatButton,
    MatIcon,
    TaskRow,
    EmptyState,
    AppDatePipe,
    CareTeamStudentsCard,
  ],
  template: `
    <div class="grid">
      <section class="card s8 flush">
        <header class="hd">
          <h2>
            {{ 'home.whatNeedsMe' | transloco }}
            @if (tasks().length) {
              <span class="count-badge">{{ tasks().length }}</span>
            }
          </h2>
        </header>
        @for (g of groups(); track g.key) {
          <div class="qhd" [class.late]="g.key === 'late'">
            <mat-icon [svgIcon]="icon(g.key)" aria-hidden="true" />
            {{ 'home.groups.' + g.key | transloco }}
          </div>
          @for (t of g.tasks; track $index) {
            <app-task-row [task]="t" [primary]="t === first()" />
          }
        } @empty {
          <app-empty-state [title]="'home.empty.tasks' | transloco" />
        }
      </section>

      <div class="s4 side">
        @if (parent()) {
          <section class="card flush people">
            <header class="hd">
              <h2>{{ 'home.myChildren' | transloco }}</h2>
            </header>
            @for (c of data().children; track c.studentId) {
              <a [routerLink]="['/my-children', c.studentId]">
                <mat-icon svgIcon="person" aria-hidden="true" />
                <span>
                  <span class="name">{{
                    lang() === 'ar' ? c.fullNameAr : (c.fullNameEn ?? c.fullNameAr)
                  }}</span>
                  <span class="sub"
                    >{{ lang() === 'ar' ? c.gradeNameAr : c.gradeNameEn }} ·
                    {{ c.branchName }}</span
                  >
                </span>
              </a>
              @if (toAnswer().get(c.studentId); as n) {
                <a
                  class="asked"
                  [routerLink]="['/my-children', c.studentId]"
                  [fragment]="questions"
                >
                  {{ 'home.askedOfYou' | transloco: { n } }}
                  <span class="cdk-visually-hidden">{{
                    lang() === 'ar' ? c.fullNameAr : (c.fullNameEn ?? c.fullNameAr)
                  }}</span>
                </a>
              }
              @for (r of newReports().get(c.studentId); track r.reportId) {
                <a
                  class="asked"
                  [routerLink]="['/my-children', c.studentId, 'reports', r.reportId]"
                >
                  {{ (r.isUpdated ? 'home.updatedReport' : 'home.newReport') | transloco }} ·
                  <bdi>{{ r.firstDay | appDate }}</bdi> –
                  <bdi>{{ r.lastDay | appDate }}</bdi>
                  <span class="cdk-visually-hidden"
                    >· {{ lang() === 'ar' ? c.fullNameAr : (c.fullNameEn ?? c.fullNameAr) }}</span
                  >
                </a>
              }
              @for (r of toDo().get(c.studentId); track r.conversationId) {
                <a class="asked" [routerLink]="['/conversations', r.conversationId]">
                  {{ 'home.askedActivities' | transloco: { n: r.count } }}
                  <span class="cdk-visually-hidden"
                    ><bdi>{{ r.title }}</bdi> ·
                    {{ lang() === 'ar' ? c.fullNameAr : (c.fullNameEn ?? c.fullNameAr) }}</span
                  >
                </a>
              }
            } @empty {
              <app-empty-state [title]="'home.empty.children' | transloco" />
            }
          </section>
        } @else {
          @if (data().careTeamStudents.items.length) {
            <app-care-team-students [students]="data().careTeamStudents" />
          }
          <section class="card flush people">
            <header class="hd">
              <h2>{{ 'home.searchStudent' | transloco }}</h2>
            </header>
            <form class="search" (ngSubmit)="search()">
              <input
                name="q"
                [(ngModel)]="query"
                [attr.aria-label]="'home.searchStudent' | transloco"
                [placeholder]="'home.searchHint' | transloco"
              />
              <button
                matButton="outlined"
                type="submit"
                [attr.aria-label]="'common.search' | transloco"
              >
                <mat-icon svgIcon="search" />
              </button>
            </form>
            @for (s of data().myStudents; track s.id) {
              <a [routerLink]="['/students', s.id]">
                <mat-icon svgIcon="person" aria-hidden="true" />
                <span>
                  <span class="name">{{
                    lang() === 'ar' ? s.fullNameAr : (s.fullNameEn ?? s.fullNameAr)
                  }}</span>
                  <span class="sub"
                    ><bdi dir="ltr">{{ s.studentNumber }}</bdi> ·
                    {{ lang() === 'ar' ? s.gradeNameAr : s.gradeNameEn }}</span
                  >
                </span>
              </a>
            }
          </section>
          @if (numbers().length) {
            <section class="card flush">
              <header class="hd">
                <h2>{{ 'home.quickLook' | transloco }}</h2>
              </header>
              @for (n of numbers(); track n.key) {
                <div class="mini">
                  <span>{{ n.key | transloco }}</span>
                  <strong>{{ n.date ? (n.value | appDate) : n.value }}</strong>
                </div>
              }
            </section>
          }
        }
      </div>
    </div>
  `,
  styleUrl: './home.css',
})
export class HomeQueue {
  private readonly router = inject(Router);
  protected readonly lang = inject(LanguageService).code;

  readonly data = input.required<HomeData>();
  readonly tasks = input.required<HomeTask[]>();
  readonly parent = input(false);

  protected query = '';
  private readonly today = signal(new Date());

  protected readonly groups = computed(() => groupTasks(this.tasks(), this.today()));
  /** The first row carries the page's one gold button. */
  protected readonly first = computed(() => this.groups()[0]?.tasks[0] ?? null);

  protected readonly questions = QUESTIONS_FRAGMENT;
  /** How many items of the school have no answer yet, by child. */
  protected readonly toAnswer = computed(
    () => new Map(this.data().parentItemsToAnswer.map((p) => [p.studentId, p.itemCount])),
  );

  /** The activity requests with something left to do at home, by child. */
  protected readonly toDo = computed(() => byChild(this.data().activitiesToDo));
  /** The progress reports that the guardian has not opened, by child. */
  protected readonly newReports = computed(() => byChild(this.data().unopenedReports));

  protected readonly numbers = computed(() => {
    const d = this.data();
    const list: { key: string; value: number | string; date?: boolean }[] = [];
    if (d.students?.myStudents != null) {
      list.push({ key: 'home.numbers.myStudents', value: d.students.myStudents });
    }
    const teaching = d.students?.teaching ?? [];
    if (teaching.length) {
      list.push({
        key: 'home.numbers.myGroups',
        value: new Set(teaching.map((t) => t.groupId ?? t.gradeId)).size,
      });
      list.push({
        key: 'home.numbers.mySubjects',
        value: new Set(teaching.map((t) => t.gradeSubjectId)).size,
      });
      list.push({ key: 'home.numbers.entryEnds', value: teaching[0].termEndDate, date: true });
    }
    return list;
  });

  protected icon(key: TaskGroupKey): string {
    return GROUP_ICONS[key];
  }

  protected search(): void {
    const q = this.query.trim();
    void this.router.navigate(['/students'], { queryParams: q ? { search: q } : {} });
  }
}
