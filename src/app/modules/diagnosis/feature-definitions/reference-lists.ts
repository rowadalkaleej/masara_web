import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe } from '@jsverse/transloco';
import { LocalNamePipe, PageHeader } from '@shared';
import { catchError, of } from 'rxjs';
import { NamedItem } from '../data-access/models';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { DX_STYLES } from '../ui/diagnosis-ui';

/** The seeded reference lists (read-only in this build): Noor disability categories and assessment instruments. */
@Component({
  selector: 'app-dx-reference-lists',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, LocalNamePipe, PageHeader],
  template: `
    <app-page-header
      [title]="'diagnosis.references.title' | transloco"
      [subtitle]="'diagnosis.references.subtitle' | transloco"
    />
    @for (list of lists; track list.key) {
      <section class="card">
        <h2 class="card-title">{{ list.key | transloco }}</h2>
        <div class="dx-wrap">
          <table class="dx">
            <thead>
              <tr>
                <th scope="col" style="inline-size: 10rem">
                  {{ 'diagnosis.fields.code' | transloco }}
                </th>
                <th scope="col">{{ 'diagnosis.fields.name' | transloco }}</th>
              </tr>
            </thead>
            <tbody>
              @for (i of list.items(); track i.id) {
                <tr>
                  <td dir="ltr" class="mono">{{ i.code }}</td>
                  <td>{{ i | localName }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    }
  `,
  styles: [DX_STYLES],
})
export class ReferenceLists {
  private readonly api = inject(DiagnosisApi);
  protected readonly lists = [
    {
      key: 'diagnosis.references.noor',
      items: toSignal(this.api.noorCategories().pipe(catchError(() => of([] as NamedItem[]))), {
        initialValue: [] as NamedItem[],
      }),
    },
    {
      key: 'diagnosis.references.instruments',
      items: toSignal(this.api.instruments().pipe(catchError(() => of([] as NamedItem[]))), {
        initialValue: [] as NamedItem[],
      }),
    },
  ];
}
