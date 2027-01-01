import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageService } from '@core';
import { AppDatePipe, EmptyState, LoadFailed, TextLangDirective } from '@shared';
import { HomeData, HomePart } from '../data-access/models';
import { HomeTask, TaskGroupKey, groupTasks, tasksFailed } from '../data-access/tasks';
import { TaskRow } from '../ui/task-row';
import { CareTeamStudentsCard } from './care-team-students';
import { ChildCards } from './child-cards';

const GROUP_ICONS: Record<TaskGroupKey, string> = {
  late: 'error',
  today: 'event',
  week: 'calendar_month',
  later: 'calendar_month',
};

/**
 * Option D3 (role dashboards): "what needs me" first, grouped late / today / this week / later, each row with the one
 * button that opens the right screen; on the side a student search, the user's students and a few plain numbers.
 * Guardians get the same list below a card for each of their children, and Supervisors the list alone, below the overview.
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
    LoadFailed,
    AppDatePipe,
    CareTeamStudentsCard,
    ChildCards,
    TextLangDirective,
  ],
  template: `
    @if (mode() === 'parent') {
      <app-child-cards [data]="data()" (retry)="retry.emit()" />
    }
    <div class="grid">
      <section class="card flush" [class]="mode() === 'staff' ? 's8' : 's12'">
        <header class="hd">
          <h2>
            {{ 'home.whatNeedsMe' | transloco }}
            @if (tasks().length && !failed()) {
              <span class="count-badge">{{ tasks().length }}</span>
            }
          </h2>
        </header>
        @if (failed()) {
          <app-load-failed class="failed" textKey="home.failed.tasks" (retry)="retry.emit()" />
        }
        @for (g of groups(); track g.key) {
          <h3 class="qhd" [class.late]="g.key === 'late'">
            <mat-icon [svgIcon]="icon(g.key)" aria-hidden="true" />
            {{ 'home.groups.' + g.key | transloco }}
          </h3>
          <div role="list">
            @for (t of g.tasks; track $index) {
              <app-task-row [task]="t" [primary]="t === first()" />
            }
          </div>
        } @empty {
          @if (!failed()) {
            <app-empty-state [title]="'home.empty.tasks' | transloco" />
          }
        }
      </section>

      @if (mode() === 'staff') {
        <div class="s4 side">
          @if (data().careTeamStudents.items.length || isMissing('careTeamStudents')) {
            <app-care-team-students
              [students]="data().careTeamStudents"
              [failed]="isMissing('careTeamStudents')"
              (retry)="retry.emit()"
            />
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
            @if (isMissing('myStudents')) {
              <app-load-failed class="failed" (retry)="retry.emit()" />
            }
            @for (s of data().myStudents; track s.id) {
              <a [routerLink]="['/students', s.id]">
                <mat-icon svgIcon="person" aria-hidden="true" />
                <div>
                  <p class="name">
                    <bdi>{{ lang() === 'ar' ? s.fullNameAr : (s.fullNameEn ?? s.fullNameAr) }}</bdi>
                  </p>
                  <p class="sub">
                    <bdi dir="ltr">{{ s.studentNumber }}</bdi> ·
                    <bdi>{{ lang() === 'ar' ? s.gradeNameAr : s.gradeNameEn }}</bdi>
                  </p>
                </div>
              </a>
            }
          </section>
          @if (numbers().length || isMissing('students')) {
            <section class="card flush">
              <header class="hd">
                <h2>{{ 'home.quickLook' | transloco }}</h2>
              </header>
              @if (isMissing('students')) {
                <app-load-failed class="failed" (retry)="retry.emit()" />
              }
              @for (n of numbers(); track n.key) {
                <div class="mini">
                  <p>{{ n.key | transloco }}</p>
                  <p class="number">{{ n.date ? (n.value | appDate) : n.value }}</p>
                </div>
              }
            </section>
          }
        </div>
      }
    </div>
  `,
  styleUrl: './home.css',
})
export class HomeQueue {
  private readonly router = inject(Router);
  protected readonly lang = inject(LanguageService).code;

  readonly data = input.required<HomeData>();
  readonly tasks = input.required<HomeTask[]>();
  /** `parent` has the cards of the children on top, and `tasks` nothing but what needs the user. */
  readonly mode = input<'staff' | 'parent' | 'tasks'>('staff');

  /** Something could not be read: everything is to be read again. */
  readonly retry = output<void>();

  protected readonly failed = computed(() => tasksFailed(this.data()));

  protected query = '';
  private readonly today = signal(new Date());

  protected readonly groups = computed(() => groupTasks(this.tasks(), this.today()));
  /** The first row carries the page's one gold button. */
  protected readonly first = computed(() => this.groups()[0]?.tasks[0] ?? null);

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

  protected isMissing(part: HomePart): boolean {
    return this.data().failed.includes(part);
  }

  protected icon(key: TaskGroupKey): string {
    return GROUP_ICONS[key];
  }

  protected search(): void {
    const q = this.query.trim();
    void this.router.navigate(['/students'], { queryParams: q ? { search: q } : {} });
  }
}
