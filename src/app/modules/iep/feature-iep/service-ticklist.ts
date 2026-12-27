import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { TranslocoPipe } from '@jsverse/transloco';
import { LocalNamePipe, Tag } from '@shared';
import { OfferedService } from '../data-access/service-models';
import { IEP_STYLES } from '../ui/iep-ui';
import { IepMinutesPipe } from '../ui/service-text';

export const SERVICE_TYPES = ['session', 'support'] as const;
export type ServiceType = (typeof SERVICE_TYPES)[number];

/** A ticked service. Its type is null until somebody has chosen it. */
export interface TickedService {
  entry: OfferedService;
  type: ServiceType | null;
}

/** Services of the catalog to tick. For each ticked one it asks whether it is a session service or a support service. */
@Component({
  selector: 'app-service-ticklist',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    IepMinutesPipe,
    LocalNamePipe,
    MatCheckbox,
    MatRadioButton,
    MatRadioGroup,
    Tag,
  ],
  template: `
    <ul>
      @for (s of services(); track s.id) {
        @let pick = ticked().get(s.id);
        <li class="offered">
          <mat-checkbox [checked]="!!pick" (change)="tick(s, $event.checked)">{{
            s | localName
          }}</mat-checkbox>
          <div class="about">
            <div class="marks">
              @if (s.isLinked) {
                <app-tag tone="success">{{ 'iep.services.offer.linked' | transloco }}</app-tag>
              }
              @for (r of s.ageRanges; track r.id) {
                <app-tag tone="primary">{{ r | localName }}</app-tag>
              } @empty {
                <app-tag>{{ 'iep.offer.allAges' | transloco }}</app-tag>
              }
            </div>
            <p class="muted">
              {{ 'iep.services.modes.' + s.mode | transloco }} ·
              @if (s.sessionMinutes !== null && s.sessionsPerWeek !== null) {
                {{ s.sessionMinutes | iepMinutes }} ·
                {{ 'iep.services.sessionsPerWeek' | transloco }}: <bdi>{{ s.sessionsPerWeek }}</bdi>
              } @else {
                {{ 'iep.services.offer.withoutSessions' | transloco }}
              }
            </p>
            @if (onTheIep().has(s.id)) {
              <p class="muted">{{ 'iep.services.offer.onTheIep' | transloco }}</p>
            }
            @if (pick && asksType()) {
              <span class="question" [id]="'type-of-' + s.id">{{
                'iep.services.offer.type' | transloco: { name: (s | localName) }
              }}</span>
              <mat-radio-group
                [attr.aria-labelledby]="'type-of-' + s.id"
                [name]="'type-of-' + s.id"
                [value]="pick.type"
                (change)="changed.emit({ entry: s, type: $event.value })"
              >
                @for (type of types; track type) {
                  <mat-radio-button [value]="type">{{
                    'iep.services.types.' + type | transloco
                  }}</mat-radio-button>
                }
              </mat-radio-group>
            }
          </div>
        </li>
      }
    </ul>
  `,
  styles: [
    IEP_STYLES,
    `
      ul {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      .offered {
        padding-block: 12px;
        border-block-end: 1px solid var(--color-border);
        overflow-wrap: anywhere;
      }
      /* Under the text of the checkbox. */
      .about {
        display: grid;
        gap: 8px;
        padding-inline-start: 40px;
      }
      .marks,
      mat-radio-group {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 8px;
      }
      p {
        margin: 0;
      }
      .question {
        font-weight: 500;
      }
    `,
  ],
})
export class ServiceTicklist {
  readonly services = input.required<readonly OfferedService[]>();
  readonly ticked = input.required<ReadonlyMap<string, TickedService>>();
  /** The entries that a service of the IEP has. They can be added again, for a second person. */
  readonly onTheIep = input.required<ReadonlySet<string>>();
  /** What a newly ticked one is. Null: nothing is assumed. */
  readonly startsAs = input.required<ServiceType | null>();
  /** Whether each can be of either type. */
  readonly asksType = input.required<boolean>();
  /** Ticked, or with another type. */
  readonly changed = output<TickedService>();
  readonly unticked = output<OfferedService>();

  protected readonly types = SERVICE_TYPES;

  protected tick(entry: OfferedService, checked: boolean): void {
    if (checked) this.changed.emit({ entry, type: this.startsAs() });
    else this.unticked.emit(entry);
  }
}
