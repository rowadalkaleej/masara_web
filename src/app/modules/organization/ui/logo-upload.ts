import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { focusAfterRemoval, WaitsDirective } from '@shared';

/** The API's limits (`LogoLimits`), checked here first so a wrong file never leaves the browser. */
export const MAX_LOGO_BYTES = 1024 * 1024;
const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

/**
 * A logo with upload and remove buttons, for branches. The parent does the upload and
 * passes back an error key when the server refuses the file.
 */
@Component({
  selector: 'app-logo-upload',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoPipe, MatButton, MatIcon, WaitsDirective],
  template: `
    <div class="logo-row">
      <div class="logo">
        @if (src(); as url) {
          <img [src]="url" [alt]="'organization.logo.alt' | transloco" />
        } @else {
          <mat-icon svgIcon="school" aria-hidden="true" />
        }
      </div>
      <div>
        <p class="muted">{{ 'organization.logo.hint' | transloco }}</p>
        @if (localError() ?? error(); as e) {
          <div class="alert alert-danger" role="alert">{{ e | transloco }}</div>
        }
        @if (editable()) {
          <input
            #file
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            (change)="pick(file)"
          />
          <button
            matButton="outlined"
            type="button"
            data-after-removal="add"
            [appWaits]="busy()"
            (click)="file.click()"
          >
            {{ 'organization.logo.upload' | transloco }}
          </button>
          @if (src()) {
            <button
              matButton
              type="button"
              data-removes
              [appWaits]="busy()"
              (click)="remove.emit()"
            >
              {{ 'organization.logo.remove' | transloco }}
            </button>
          }
        }
      </div>
    </div>
  `,
  styles: `
    .logo-row {
      display: flex;
      gap: 16px;
      align-items: center;
      flex-wrap: wrap;
    }
    .logo {
      inline-size: 88px;
      block-size: 88px;
      border-radius: 12px;
      border: 1px solid var(--color-border);
      background: var(--color-surface);
      color: var(--color-primary);
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
    }
    .logo img {
      inline-size: 100%;
      block-size: 100%;
      object-fit: contain;
    }
    .logo mat-icon {
      inline-size: 40px;
      block-size: 40px;
    }
  `,
})
export class LogoUpload {
  readonly src = input<string | null>(null);
  readonly editable = input(false);
  readonly busy = input(false);
  /** A server error key for the last upload. */
  readonly error = input<string | null>(null);

  readonly upload = output<File>();
  readonly remove = output<void>();

  protected readonly localError = signal<string | null>(null);

  constructor() {
    focusAfterRemoval(() => this.src());
  }

  protected pick(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    if (!LOGO_TYPES.includes(file.type)) {
      this.localError.set('organization.errors.organization.files.unsupported_type');
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      this.localError.set('organization.errors.organization.files.too_large');
      return;
    }
    this.localError.set(null);
    this.upload.emit(file);
  }
}
