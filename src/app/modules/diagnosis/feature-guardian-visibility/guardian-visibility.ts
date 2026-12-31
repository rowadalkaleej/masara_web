import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { ApiError, NotificationService } from '@core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ConfirmService, Tag, WaitsDirective } from '@shared';
import { DiagnosisApi } from '../data-access/diagnosis.api';
import { HideableKind } from '../data-access/models';
import { diagnosisErrorKey } from '../ui/diagnosis-ui';

/**
 * Whether a part of the diagnosis is hidden from the guardian: a mark for every reader, and the button of a Supervisor.
 * Before a part is shown again it says that the guardian is notified, and only when they are: they are not while the part
 * stays out of their sight for another reason.
 */
@Component({
  selector: 'app-guardian-visibility',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, MatButton, MatIcon, Tag, WaitsDirective],
  template: `
    @if (isHidden()) {
      <app-tag>{{ 'diagnosis.visibility.hidden.' + kind() | transloco }}</app-tag>
    }
    @if (canHide()) {
      <button matButton type="button" [appWaits]="busy()" (click)="toggle()">
        <mat-icon [svgIcon]="isHidden() ? 'visibility' : 'visibility_off'" />
        {{ 'diagnosis.visibility.' + (isHidden() ? 'show' : 'hide') | transloco }}
        <span class="cdk-visually-hidden">{{ name() }}</span>
      </button>
    }
    @if (error(); as e) {
      <span class="alert alert-danger" role="alert">{{ e | transloco }}</span>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
    }
  `,
})
export class GuardianVisibility {
  private readonly api = inject(DiagnosisApi);
  private readonly confirm = inject(ConfirmService);
  private readonly notifications = inject(NotificationService);

  readonly kind = input.required<HideableKind>();
  /** The id of the part. */
  readonly partId = input.required<string>();
  /** What the part is called. */
  readonly name = input.required<string>();
  readonly isHidden = input.required<boolean>();
  readonly canHide = input.required<boolean>();
  /** The guardian sees the part as soon as it is not hidden: it is approved, and nothing around it is hidden. */
  readonly isWithinSight = input.required<boolean>();
  /** Whether the part is hidden now. */
  readonly changed = output<boolean>();
  /** The page is out of date: it has to load again and say why. */
  readonly outdated = output<ApiError>();

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async toggle(): Promise<void> {
    const isHidden = !this.isHidden();
    if (!isHidden && this.isWithinSight() && !(await this.confirmShow())) return;
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.api.setGuardianVisibility(this.kind(), this.partId(), isHidden).subscribe({
      next: () => {
        this.busy.set(false);
        this.notifications.success(`diagnosis.visibility.${isHidden ? 'nowHidden' : 'nowShown'}`);
        this.changed.emit(isHidden);
      },
      error: (e: ApiError) => {
        this.busy.set(false);
        if (e.status === 403 || e.status === 404) {
          this.outdated.emit(e);
          return;
        }
        this.error.set(diagnosisErrorKey(e));
      },
    });
  }

  private confirmShow(): Promise<boolean> {
    return this.confirm.ask({
      titleKey: 'diagnosis.visibility.confirmShow.title',
      messageKey: 'diagnosis.visibility.confirmShow.message',
      params: { name: this.name() },
      acceptKey: 'diagnosis.visibility.show',
    });
  }
}
