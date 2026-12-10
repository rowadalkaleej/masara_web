import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, EmptyState, PageHeader } from '@shared';
import { catchError, map, of } from 'rxjs';
import { EvaluationTask } from '../data-access/models';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { DX_STYLES, DxPairPipe, DxStatusTag } from '../ui/diagnosis-ui';

/** "My evaluation tasks" (W5): the open sections assigned to the caller, oldest first. */
@Component({
  selector: 'app-dx-my-tasks',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    RouterLink,
    AppDatePipe,
    PageHeader,
    EmptyState,
    DxStatusTag,
    DxPairPipe,
  ],
  template: `
    <app-page-header
      [title]="'diagnosis.tasks.title' | transloco"
      [subtitle]="'diagnosis.tasks.subtitle' | transloco"
    />
    @if (tasks(); as list) {
      @if (list.length) {
        <div class="card dx-wrap">
          <table class="dx">
            <thead>
              <tr>
                <th scope="col">{{ 'diagnosis.reports.student' | transloco }}</th>
                <th scope="col">{{ 'diagnosis.evaluations.type' | transloco }}</th>
                <th scope="col">{{ 'diagnosis.metrics.discipline' | transloco }}</th>
                <th scope="col">{{ 'diagnosis.evaluations.startedAt' | transloco }}</th>
                <th scope="col" class="num">{{ 'diagnosis.evaluations.progress' | transloco }}</th>
                <th scope="col" style="inline-size: 8rem">
                  {{ 'diagnosis.fields.status' | transloco }}
                </th>
              </tr>
            </thead>
            <tbody>
              @for (t of list; track t.sectionId) {
                <tr>
                  <td>
                    <a [routerLink]="['/diagnosis/evaluations', t.evaluationId]">{{
                      t | dxPair: 'student'
                    }}</a>
                    <span class="muted mono" dir="ltr"> {{ t.studentNumber }}</span>
                  </td>
                  <td>{{ 'diagnosis.evaluationTypes.' + t.type | transloco }}</td>
                  <td>{{ 'diagnosis.disciplines.' + t.discipline | transloco }}</td>
                  <td>{{ t.startedAt | appDate }}</td>
                  <td class="num">{{ t.answeredCount }} / {{ t.itemCount }}</td>
                  <td><app-dx-status [status]="t.status" /></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <app-empty-state [title]="'diagnosis.tasks.empty' | transloco" />
      }
    }
  `,
  styles: [DX_STYLES],
})
export class MyTasks {
  private readonly api = inject(DiagnosisApi);
  protected readonly tasks = toSignal(
    this.api.myTasks().pipe(
      map((t) => [...t].sort((a, b) => a.startedAt.localeCompare(b.startedAt))),
      catchError(() => of([] as EvaluationTask[])),
    ),
  );
}
