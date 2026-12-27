import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  input,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppDatePipe, LocalNamePipe, Tag } from '@shared';
import { IepPrint } from '../data-access/print-models';
import { SettingsCard } from '../feature-iep/settings-card';
import { FieldTextPipe } from '../ui/field-text';
import {
  IEP_STYLES,
  IepAgePipe,
  IepNamesPipe,
  IepPersonPipe,
  IepStatusTag,
  IepStudentLinePipe,
  IepTextPipe,
} from '../ui/iep-ui';
import { ObjectiveView } from '../ui/objective-view';
import { PointView } from '../ui/point-view';
import { IepMinutesPipe, ServiceDaysText } from '../ui/service-text';
import { IepCalendarView } from './iep-calendar';
import { WideTable } from './wide-table';

/**
 * The IEP as it is printed: its head, then every part in the order of the page of the IEP, and the calendar of weeks on sheets
 * of its own. An empty part is left out. It has no part for the medications, the reviews and what is only suggested, because
 * the API never gives them for paper.
 */
@Component({
  selector: 'app-printed-iep',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoPipe,
    AppDatePipe,
    FieldTextPipe,
    IepAgePipe,
    IepCalendarView,
    IepMinutesPipe,
    IepNamesPipe,
    IepPersonPipe,
    IepStatusTag,
    IepStudentLinePipe,
    IepTextPipe,
    LocalNamePipe,
    ObjectiveView,
    PointView,
    ServiceDaysText,
    SettingsCard,
    Tag,
    WideTable,
  ],
  template: `
    @let i = print().iep;
    <section class="card head">
      <p class="school">{{ 'app.school' | transloco }}</p>
      <h2 #heading class="name" tabindex="-1">
        {{ 'iep.title' | transloco }} · <bdi>{{ i.student | iepStudentLine }}</bdi>
      </h2>
      @if (i.status === 'Draft') {
        <p class="draft">{{ 'iep.print.isDraft' | transloco }}</p>
      }
      <dl class="fields">
        <dt>{{ 'iep.status' | transloco }}</dt>
        <dd><app-iep-status [status]="i.status" /></dd>
        @if (i.startDate) {
          <dt>{{ 'iep.startDate' | transloco }}</dt>
          <dd>
            <bdi>{{ i.startDate | appDate }}</bdi>
          </dd>
          <dt>{{ 'iep.endDate' | transloco }}</dt>
          <dd>
            <bdi>{{ i.endDate | appDate }}</bdi>
          </dd>
        }
        <dt>{{ 'iep.print.printedBy' | transloco }}</dt>
        <dd>
          <bdi>{{ print().printedBy | iepPerson }}</bdi> ·
          <bdi>{{ print().printedOn | appDate }}</bdi>
        </dd>
      </dl>
    </section>

    @if (i.ended; as end) {
      <section class="card ended">
        <h2 class="card-title">{{ 'iep.ended.title.' + i.status | transloco }}</h2>
        <dl class="fields">
          <dt>{{ 'iep.ended.at' | transloco }}</dt>
          <dd>
            <bdi>{{ end.at | appDate }}</bdi>
          </dd>
          <dt>{{ 'iep.ended.by' | transloco }}</dt>
          <dd>
            {{ end.by ? (end.by | iepPerson) : ('iep.ended.byItself' | transloco) }}
          </dd>
          @if (end.reason) {
            <dt>{{ 'iep.actions.reason' | transloco }}</dt>
            <dd class="text">
              <bdi>{{ end.reason }}</bdi>
            </dd>
          }
        </dl>
      </section>
    }

    <section class="card about">
      <h2 class="card-title">{{ 'iep.about' | transloco }}</h2>
      <dl class="fields">
        @if (i.status === 'Draft') {
          <dt>{{ 'iep.activateBy' | transloco }}</dt>
          <dd>
            <bdi>{{ i.activateBy | appDate }}</bdi>
          </dd>
        }
        <dt>{{ 'iep.createdAt' | transloco }}</dt>
        <dd>
          <bdi>{{ i.createdAt | appDate }}</bdi>
        </dd>
        <dt>{{ 'iep.age' | transloco }}</dt>
        <dd>{{ i.ageInMonths | iepAge }} {{ 'iep.ageHint' | transloco }}</dd>
        @if (i.ageRange; as range) {
          <dt>{{ 'iep.ageRange' | transloco }}</dt>
          <dd>{{ range | localName }}</dd>
        }
        <dt>{{ 'iep.template' | transloco }}</dt>
        <dd>{{ i.template | localName }}</dd>
      </dl>
    </section>

    @if (i.guardianView; as view) {
      <section class="card guardian-view">
        <h2 class="card-title">{{ 'iep.guardianView.title' | transloco }}</h2>
        @if (view.isCancelledShown === false) {
          <p>{{ 'iep.guardianView.cancelled.hidden' | transloco }}</p>
        } @else {
          <p>{{ view.parts.join(',') | iepField: 'guardianView' }}</p>
        }
      </section>
    }

    @if (i.presentLevel.length) {
      <section class="card present-level">
        <h2 class="card-title">{{ 'iep.presentLevel.title' | transloco }}</h2>
        <app-wide-table [name]="'iep.presentLevel.title' | transloco"
          ><table>
            <thead>
              <tr>
                <th scope="col">{{ 'iep.print.domain' | transloco }}</th>
                <th scope="col">{{ 'iep.presentLevel.strengths' | transloco }}</th>
                <th scope="col">{{ 'iep.presentLevel.needs' | transloco }}</th>
              </tr>
            </thead>
            <tbody>
              @for (l of i.presentLevel; track l.id) {
                <tr>
                  <th scope="row">{{ l.domain | localName }}</th>
                  <td class="text">
                    <bdi>{{ (l.strengths | iepText) || '—' }}</bdi>
                  </td>
                  <td class="text">
                    <bdi>{{ (l.needs | iepText) || '—' }}</bdi>
                  </td>
                </tr>
              }
            </tbody>
          </table></app-wide-table
        >
      </section>
    }

    @for (kind of goals(); track kind.key) {
      <section class="card goals">
        <h2 class="card-title">{{ 'iep.goals.' + kind.key + '.title' | transloco }}</h2>
        @for (g of kind.goals; track g.id) {
          <h3>
            @if (kind.key === 'skills') {
              {{ g.domain | localName }}
            } @else if (g.subject) {
              {{ g.subject | localName }}
            } @else {
              {{ 'iep.goals.noSubject' | transloco }}
            }
          </h3>
          @for (o of g.objectives; track o.id) {
            <app-objective-view class="objective" [objective]="o" [members]="i.careTeam" />
          }
          @if (g.pointsWithoutObjective.length) {
            <h4>{{ 'iep.goals.withoutObjective' | transloco }}</h4>
            @for (p of g.pointsWithoutObjective; track p.id) {
              <app-point-view class="point" [point]="p" />
            }
          }
        }
      </section>
    }

    @if (i.services.sessionServices.length) {
      <section class="card session-services">
        <h2 class="card-title">{{ 'iep.services.session.title' | transloco }}</h2>
        <app-wide-table [name]="'iep.services.session.title' | transloco"
          ><table>
            <thead>
              <tr>
                <th scope="col">{{ 'iep.services.service' | transloco }}</th>
                <th scope="col">{{ 'iep.services.provider' | transloco }}</th>
                <th scope="col">{{ 'iep.services.sessionsPerWeek' | transloco }}</th>
                <th scope="col">{{ 'iep.services.sessionMinutes' | transloco }}</th>
                <th scope="col">{{ 'iep.services.mode' | transloco }}</th>
                <th scope="col">{{ 'iep.services.days' | transloco }}</th>
                <th scope="col">{{ 'iep.services.total' | transloco }}</th>
              </tr>
            </thead>
            <tbody>
              @for (s of i.services.sessionServices; track s.id) {
                <tr>
                  <th scope="row">
                    {{ s.service | localName }}
                    @if (s.hasEnded) {
                      <app-tag>{{ 'iep.services.ended' | transloco }}</app-tag>
                    }
                  </th>
                  <td>{{ s.provider | iepPerson }}</td>
                  <td>{{ s.sessionsPerWeek }}</td>
                  <td>{{ s.sessionMinutes | iepMinutes }}</td>
                  <td>{{ 'iep.services.modes.' + s.mode | transloco }}</td>
                  <td><app-service-days [service]="s" /></td>
                  <td>{{ s.totalSessions ?? '—' }}</td>
                </tr>
              }
            </tbody>
          </table></app-wide-table
        >
      </section>
    }

    @if (i.services.supportServices.length) {
      <section class="card support-services">
        <h2 class="card-title">{{ 'iep.services.support.title' | transloco }}</h2>
        <app-wide-table [name]="'iep.services.support.title' | transloco"
          ><table>
            <thead>
              <tr>
                <th scope="col">{{ 'iep.services.service' | transloco }}</th>
                <th scope="col">{{ 'iep.services.goal' | transloco }}</th>
                <th scope="col">{{ 'iep.services.activities' | transloco }}</th>
                <th scope="col">{{ 'iep.services.responsible' | transloco }}</th>
                <th scope="col">{{ 'iep.services.days' | transloco }}</th>
              </tr>
            </thead>
            <tbody>
              @for (s of i.services.supportServices; track s.id) {
                <tr>
                  <th scope="row">
                    {{ s.service | localName }}
                    @if (s.hasEnded) {
                      <app-tag>{{ 'iep.services.ended' | transloco }}</app-tag>
                    }
                    @if (s.outsideCentre) {
                      <div>
                        {{ 'iep.services.outsideCentre' | transloco }}:
                        <bdi>{{ s.outsideCentre }}</bdi>
                      </div>
                    }
                  </th>
                  <td class="text">
                    <bdi>{{ s.goal }}</bdi>
                  </td>
                  <td class="text">
                    <bdi>{{ s.activities }}</bdi>
                  </td>
                  <td>{{ s.responsible | iepPerson }}</td>
                  <td><app-service-days [service]="s" /></td>
                </tr>
              }
            </tbody></table
        ></app-wide-table>
      </section>
    }

    @if (i.accommodations.items.length) {
      <section class="card accommodations">
        <h2 class="card-title">{{ 'iep.accommodations.title' | transloco }}</h2>
        <app-wide-table [name]="'iep.accommodations.title' | transloco"
          ><table>
            <thead>
              <tr>
                <th scope="col">{{ 'iep.accommodations.title' | transloco }}</th>
                <th scope="col">{{ 'iep.accommodations.type' | transloco }}</th>
                <th scope="col">{{ 'iep.accommodations.subjects' | transloco }}</th>
                <th scope="col">{{ 'iep.accommodations.note' | transloco }}</th>
              </tr>
            </thead>
            <tbody>
              @for (a of i.accommodations.items; track a.id) {
                <tr>
                  <th scope="row">{{ a.accommodation | localName }}</th>
                  <td>{{ 'iep.accommodations.types.' + a.type | transloco }}</td>
                  <td>
                    {{
                      a.forAllSubjects
                        ? ('iep.accommodations.allSubjects' | transloco)
                        : (a.subjects | iepNames)
                    }}
                  </td>
                  <td class="text">
                    <bdi>{{ a.note ?? '—' }}</bdi>
                  </td>
                </tr>
              }
            </tbody>
          </table></app-wide-table
        >
      </section>
    }

    @if (i.placement; as p) {
      <section class="card placement">
        <h2 class="card-title">{{ 'iep.placement.title' | transloco }}</h2>
        <p>{{ 'iep.placement.kinds.' + p.kind | transloco }}</p>
        @if (p.periodsPerWeek !== null || p.sharedActivities) {
          <dl class="fields">
            @if (p.periodsPerWeek !== null) {
              <dt>{{ 'iep.placement.periodsPerWeek' | transloco }}</dt>
              <dd>{{ p.periodsPerWeek }}</dd>
            }
            @if (p.sharedActivities) {
              <dt>{{ 'iep.placement.sharedActivities' | transloco }}</dt>
              <dd class="text">
                <bdi>{{ p.sharedActivities }}</bdi>
              </dd>
            }
          </dl>
        }
      </section>
    }

    @if (i.sessionForms.length) {
      <section class="card session-forms">
        <h2 class="card-title">{{ 'iep.sessionForms.title' | transloco }}</h2>
        <ul>
          @for (f of i.sessionForms; track f.id) {
            <li>{{ f.sessionForm | localName }}</li>
          }
        </ul>
      </section>
    }

    @if (i.classTimetable; as file) {
      <section class="card class-timetable">
        <h2 class="card-title">{{ 'iep.classTimetable.title' | transloco }}</h2>
        <p>
          {{ 'iep.print.attachedFile' | transloco }} <bdi>{{ file.fileName }}</bdi>
        </p>
      </section>
    }

    @if (i.sections.behaviourPlan.entries.length) {
      <section class="card behaviour-plan">
        <h2 class="card-title">{{ 'iep.sections.names.BehaviourPlan' | transloco }}</h2>
        @for (b of i.sections.behaviourPlan.entries; track b.id) {
          <div class="entry">
            <h3>
              <bdi>{{ b.behaviour }}</bdi>
            </h3>
            <dl class="fields">
              <dt>{{ 'iep.behaviour.likelyReason' | transloco }}</dt>
              <dd>{{ 'iep.behaviour.reasons.' + b.likelyReason | transloco }}</dd>
              <dt>{{ 'iep.behaviour.replacementBehaviour' | transloco }}</dt>
              <dd class="text">
                <bdi>{{ b.replacementBehaviour }}</bdi>
              </dd>
              <dt>{{ 'iep.behaviour.strategies' | transloco }}</dt>
              <dd>{{ b.strategies | iepNames }}</dd>
              <dt>{{ 'iep.behaviour.whatToDo' | transloco }}</dt>
              <dd class="text">
                <bdi>{{ b.whatToDo }}</bdi>
              </dd>
              <dt>{{ 'iep.behaviour.responsible' | transloco }}</dt>
              <dd>{{ b.responsible | iepPerson }}</dd>
              @if (b.objective && !b.objective.isPending) {
                <dt>{{ 'iep.behaviour.objective' | transloco }}</dt>
                <dd>
                  <bdi>{{ b.objective.performance | iepText }}</bdi>
                </dd>
              }
            </dl>
          </div>
        }
      </section>
    }

    @if (i.sections.transitionPlan; as t) {
      @if (t.type) {
        <section class="card transition-plan">
          <h2 class="card-title">{{ 'iep.sections.names.TransitionPlan' | transloco }}</h2>
          <dl class="fields">
            <dt>{{ 'iep.transition.type' | transloco }}</dt>
            <dd>{{ 'iep.transition.types.' + t.type | transloco }}</dd>
            <dt>{{ 'iep.transition.expectedDate' | transloco }}</dt>
            <dd>
              <bdi>{{ t.expectedDate | appDate }}</bdi>
            </dd>
          </dl>
          @if (t.actions.length) {
            <app-wide-table [name]="'iep.sections.names.TransitionPlan' | transloco"
              ><table>
                <thead>
                  <tr>
                    <th scope="col">{{ 'iep.transition.description' | transloco }}</th>
                    <th scope="col">{{ 'iep.transition.responsible' | transloco }}</th>
                    <th scope="col">{{ 'iep.transition.dueDate' | transloco }}</th>
                    <th scope="col">{{ 'iep.transition.done' | transloco }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (a of t.actions; track a.id) {
                    <tr>
                      <th scope="row" class="text">
                        <bdi>{{ a.description }}</bdi>
                      </th>
                      <td>{{ a.responsible | iepPerson }}</td>
                      <td>
                        <bdi>{{ a.dueDate | appDate }}</bdi>
                      </td>
                      <td>
                        {{ 'iep.transition.isDone.' + a.isDone | transloco }}
                        @if (a.doneBy) {
                          · {{ a.doneBy | iepPerson }} · <bdi>{{ a.doneAt | appDate }}</bdi>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table></app-wide-table
            >
          }
        </section>
      }
    }

    @if (i.sections.familyRole; as f) {
      @if (f.practices.length || f.contactHow || f.contactHowOften || f.guidance) {
        <section class="card family-role">
          <h2 class="card-title">{{ 'iep.sections.names.FamilyRole' | transloco }}</h2>
          @if (f.practices.length) {
            <app-wide-table [name]="'iep.sections.names.FamilyRole' | transloco"
              ><table>
                <thead>
                  <tr>
                    <th scope="col">{{ 'iep.family.objective' | transloco }}</th>
                    <th scope="col">{{ 'iep.family.instruction' | transloco }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (p of f.practices; track p.id) {
                    <tr>
                      <th scope="row">
                        <bdi>{{ p.objective.performance | iepText }}</bdi>
                      </th>
                      <td class="text">
                        <bdi>{{ p.instruction | iepText }}</bdi>
                      </td>
                    </tr>
                  }
                </tbody>
              </table></app-wide-table
            >
          }
          <dl class="fields">
            @for (name of familyTexts; track name) {
              @if (f[name]; as text) {
                <dt>{{ 'iep.family.' + name | transloco }}</dt>
                <dd class="text">
                  <bdi>{{ text }}</bdi>
                </dd>
              }
            }
          </dl>
        </section>
      }
    }

    @if (i.sections.consultation.entries.length) {
      <section class="card consultation">
        <h2 class="card-title">{{ 'iep.sections.names.Consultation' | transloco }}</h2>
        @for (c of i.sections.consultation.entries; track c.id) {
          <div class="entry">
            <h3>
              <bdi>{{ c.topic }}</bdi> · <bdi>{{ c.heldOn | appDate }}</bdi>
            </h3>
            <dl class="fields">
              @for (name of consultationTexts; track name) {
                @if (c[name]; as text) {
                  <dt>{{ 'iep.consultation.' + name | transloco }}</dt>
                  <dd class="text">
                    <bdi>{{ text }}</bdi>
                  </dd>
                }
              }
              <dt>{{ 'iep.consultation.addedBy' | transloco }}</dt>
              <dd>{{ c.addedBy | iepPerson }}</dd>
            </dl>
          </div>
        }
      </section>
    }

    @if (i.services.medicalSupport.staffNote; as text) {
      <section class="card staff-note">
        <h2 class="card-title">{{ 'iep.notes.staff-note.title' | transloco }}</h2>
        <p class="text">
          <bdi>{{ text }}</bdi>
        </p>
      </section>
    }

    @if (i.careTeam.length || i.requiredSpecializations.length) {
      <section class="card care-team">
        <h2 class="card-title">{{ 'iep.print.careTeam' | transloco }}</h2>
        @if (i.careTeam.length) {
          <app-wide-table [name]="'iep.print.careTeam' | transloco"
            ><table>
              <thead>
                <tr>
                  <th scope="col">{{ 'iep.print.member' | transloco }}</th>
                  <th scope="col">{{ 'iep.careTeam.responsible' | transloco }}</th>
                </tr>
              </thead>
              <tbody>
                @for (m of i.careTeam; track m.user.id) {
                  <tr>
                    <th scope="row">{{ m.user | iepPerson }}</th>
                    <td>{{ m.responsibleFor }}</td>
                  </tr>
                }
              </tbody>
            </table></app-wide-table
          >
        }
        @if (i.requiredSpecializations.length) {
          <h3>{{ 'iep.print.requiredSpecializations' | transloco }}</h3>
          <ul>
            @for (r of i.requiredSpecializations; track r.specialization.id) {
              <li>
                {{ r.specialization | localName }}:
                {{ 'iep.print.isCovered.' + r.isCovered | transloco }}
              </li>
            }
          </ul>
        }
      </section>
    }

    @if (i.teamMeeting; as m) {
      <section class="card team-meeting">
        <h2 class="card-title">{{ 'iep.teamMeeting.title' | transloco }}</h2>
        <dl class="fields">
          <dt>{{ 'iep.teamMeeting.heldOn' | transloco }}</dt>
          <dd>
            <bdi>{{ m.heldOn | appDate }}</bdi>
          </dd>
          <dt>{{ 'iep.teamMeeting.attendees' | transloco }}</dt>
          <dd class="text">
            <bdi>{{ m.attendees }}</bdi>
          </dd>
          @if (m.signedCopy) {
            <dt>{{ 'iep.teamMeeting.copy.file' | transloco }}</dt>
            <dd>
              <bdi>{{ m.signedCopy.fileName }}</bdi>
            </dd>
          }
        </dl>
      </section>
    }

    <app-settings-card [settings]="i.settings" [canEdit]="false" [isDraft]="i.status === 'Draft'" />

    @for (note of notes(); track note.kind) {
      <section class="card note">
        <h2 class="card-title">{{ 'iep.notes.' + note.kind + '.title' | transloco }}</h2>
        <p class="text">
          <bdi>{{ note.text }}</bdi>
        </p>
      </section>
    }

    @if (print().calendar; as calendar) {
      <app-iep-calendar [calendar]="calendar" />
    }
  `,
  styles: [
    IEP_STYLES,
    `
      :host {
        display: grid;
        gap: 16px;
      }
      section,
      app-settings-card {
        display: block;
        min-inline-size: 0;
      }
      p {
        margin: 0 0 8px;
      }
      .school {
        font-weight: 700;
      }
      .name {
        margin: 0 0 12px;
        font-size: 20px;
        overflow-wrap: anywhere;
      }
      .draft {
        padding: 8px 12px;
        border: 2px solid currentcolor;
        font-weight: 700;
      }
      h3 {
        margin: 16px 0 8px;
        font-size: 16px;
        overflow-wrap: anywhere;
      }
      h4 {
        margin: 12px 0 4px;
        font-size: 14px;
      }
      .objective,
      .point {
        padding-block: 8px;
      }
      .objective + .objective,
      .entry + .entry {
        border-block-start: 1px solid var(--color-border-strong);
      }
      table {
        inline-size: 100%;
        border-collapse: collapse;
      }
      th,
      td {
        padding: 6px 8px;
        border: 1px solid var(--color-border-strong);
        text-align: start;
        vertical-align: top;
      }
      thead th {
        font-weight: 700;
      }
      tbody th {
        font-weight: 500;
      }
      .fields + app-wide-table,
      app-wide-table + .fields {
        margin-block-start: 12px;
      }
      ul {
        margin: 0;
        padding-inline-start: 16px;
      }
      @media print {
        :host {
          display: block;
          font-size: 10pt;
        }
        section,
        app-settings-card {
          margin-block-end: 6mm;
        }
        .name {
          font-size: 15pt;
        }
        .fields {
          gap: 1mm 4mm;
        }
        th,
        td {
          border-color: #000;
          overflow-wrap: anywhere;
        }
        thead {
          display: table-header-group;
        }
        tr,
        .objective,
        .point,
        .entry {
          break-inside: avoid;
        }
        h2,
        h3,
        h4 {
          break-after: avoid;
        }
      }
    `,
  ],
})
export class PrintedIep {
  readonly print = input.required<IepPrint>();

  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');

  protected readonly familyTexts = ['contactHow', 'contactHowOften', 'guidance'] as const;
  protected readonly consultationTexts = ['participants', 'outcome', 'notes'] as const;
  protected readonly goals = computed(() => {
    const { academicServices, skillServices } = this.print().iep;
    return [
      { key: 'academic', goals: academicServices },
      { key: 'skills', goals: skillServices },
    ]
      .map(({ key, goals }) => ({
        key,
        goals: goals.filter((g) => g.objectives.length || g.pointsWithoutObjective.length),
      }))
      .filter(({ goals }) => goals.length);
  });
  protected readonly notes = computed(() => {
    const { familyPriorities, studentViews } = this.print().iep;
    return [
      { kind: 'family-priorities', text: familyPriorities },
      { kind: 'student-views', text: studentViews },
    ].filter(({ text }) => text);
  });

  focus(): void {
    this.heading().nativeElement.focus();
  }
}
