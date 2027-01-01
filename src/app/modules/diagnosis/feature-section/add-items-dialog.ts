import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { ApiError } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  LoadFailed,
  LocalNamePipe,
  WaitsDirective,
  staysOpenWhile,
  TextLangDirective,
} from '@shared';
import { CatalogName } from '../data-access/models';
import { ItemOption, SectionDetails } from '../data-access/section-models';
import { SectionsApi } from '../data-access/sections.api';
import { DialogResult, diagnosisErrorKey, mustReload } from '../ui/diagnosis-ui';

/** Adds skill items to a section, among those the catalog offers for it. */
@Component({
  selector: 'app-add-items-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    LocalNamePipe,
    LoadFailed,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatCheckbox,
    MatButton,
    WaitsDirective,
    TextLangDirective,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'diagnosis.sections.items.add' | transloco }}</h2>
    <mat-dialog-content>
      @if (error(); as e) {
        <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
      }
      @if (options()) {
        <p class="muted">{{ 'diagnosis.sections.items.addHint' | transloco }}</p>
        @for (a of areas(); track a.area.id) {
          <h3>
            <bdi>{{ a.area | localName }}</bdi>
          </h3>
          @for (o of a.options; track o.skillItemId) {
            <div>
              <mat-checkbox
                [checked]="chosen().has(o.skillItemId)"
                (change)="choose(o.skillItemId, $event.checked)"
                ><bdi>{{ o | localName }}</bdi></mat-checkbox
              >
            </div>
          }
        } @empty {
          <p class="muted" role="status">{{ 'diagnosis.sections.items.noneToAdd' | transloco }}</p>
        }
      } @else if (failed()) {
        <app-load-failed (retry)="load()" />
      } @else {
        <p class="muted" role="status">{{ 'common.loading' | transloco }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      @if (options()?.length && !chosen().size) {
        <span class="muted" aria-hidden="true">{{ 'diagnosis.chooseOne' | transloco }}</span>
      }
      <button matButton type="button" mat-dialog-close [appWaits]="busy()">
        {{ 'common.cancel' | transloco }}
      </button>
      @if (options()?.length) {
        <button
          matButton="filled"
          type="button"
          [appWaits]="busy()"
          [notNow]="!chosen().size && 'diagnosis.chooseOne'"
          (click)="add()"
        >
          {{ 'diagnosis.sections.items.addChosen' | transloco }}
          <bdi dir="ltr">({{ chosen().size }})</bdi>
        </button>
      }
    </mat-dialog-actions>
  `,
  styles: `
    p {
      margin: 0;
    }
    h3 {
      margin: 16px 0 4px;
      font-size: 14px;
      font-weight: 700;
    }
  `,
})
export class AddItemsDialog {
  private readonly api = inject(SectionsApi);
  private readonly ref =
    inject<MatDialogRef<AddItemsDialog, DialogResult<SectionDetails>>>(MatDialogRef);
  private readonly section = inject<SectionDetails>(MAT_DIALOG_DATA);

  protected readonly options = signal<ItemOption[] | null>(null);
  protected readonly failed = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  /** The ids of the chosen skill items. */
  protected readonly chosen = signal<ReadonlySet<string>>(new Set());
  protected readonly areas = computed(() => {
    const areas = new Map<string, { area: CatalogName; options: ItemOption[] }>();
    for (const o of this.options() ?? []) {
      const area = areas.get(o.skillArea.id) ?? { area: o.skillArea, options: [] };
      area.options.push(o);
      areas.set(o.skillArea.id, area);
    }
    return [...areas.values()];
  });

  constructor() {
    staysOpenWhile(() => this.busy());
    this.load();
  }

  protected load(): void {
    this.failed.set(false);
    this.api.itemOptions(this.section.id).subscribe({
      next: (options) => this.options.set(options),
      error: () => this.failed.set(true),
    });
  }

  protected choose(id: string, checked: boolean): void {
    this.chosen.update((chosen) => {
      const next = new Set(chosen);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  protected add(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.addItems(this.section, [...this.chosen()]).subscribe({
      next: (done) => this.ref.close({ done }),
      error: (e: ApiError) => {
        this.busy.set(false);
        if (mustReload(e)) this.ref.close({ error: e });
        else this.error.set(diagnosisErrorKey(e));
      },
    });
  }
}
