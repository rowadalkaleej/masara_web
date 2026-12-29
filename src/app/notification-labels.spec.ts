import { TestBed } from '@angular/core/testing';
import { NotificationService, provideTheme } from '@core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import {
  NotificationsApi,
  TemplateItem,
} from '@modules/notifications/data-access/notifications.api';
import { TemplatesPage } from '@modules/notifications/feature/templates';
import { of } from 'rxjs';
import ar from '../../public/i18n/notifications/ar.json';
import en from '../../public/i18n/notifications/en.json';

const template: TemplateItem = {
  id: 't1',
  key: '',
  channel: 'Sms',
  titleAr: '',
  titleEn: '',
  bodyAr: '',
  bodyEn: '',
  version: 1,
};

// Here and not beside the screen, because files in a module may not reach the real translations outside it.
describe('notification template labels, with the real translations', () => {
  it.each([
    {
      key: 'identity.supervisor_appointment_made',
      language: 'en',
      label: 'Appointment of a Supervisor waiting for the Branch Manager',
    },
    {
      key: 'identity.supervisor_appointment_made',
      language: 'ar',
      label: 'تعيين مشرف بانتظار موافقة مدير الفرع',
    },
    {
      key: 'identity.supervisor_appointment_approved',
      language: 'en',
      label: 'Appointment of a Supervisor approved',
    },
    {
      key: 'identity.supervisor_appointment_approved',
      language: 'ar',
      label: 'الموافقة على تعيين مشرف',
    },
    {
      key: 'identity.supervisor_appointment_declined',
      language: 'en',
      label: 'Appointment of a Supervisor declined',
    },
    { key: 'identity.supervisor_appointment_declined', language: 'ar', label: 'رفض تعيين مشرف' },
    {
      key: 'iep.session_file_to_see',
      language: 'en',
      label: 'File of a session shown to the guardians',
    },
    {
      key: 'iep.session_file_to_see',
      language: 'ar',
      label: 'عرض ملف من جلسة على أولياء الأمور',
    },
    { key: 'parents.invited', language: 'en', label: 'Guardian invited to their account' },
    { key: 'parents.invited', language: 'ar', label: 'دعوة ولي أمر إلى حسابه' },
    {
      key: 'iep.week_changed',
      language: 'en',
      label: 'Session in the coming days changed, to the guardians',
    },
    {
      key: 'iep.week_changed',
      language: 'ar',
      label: 'تغيير في جلسات الأيام القريبة، لأولياء الأمر',
    },
    { key: 'conversations.message_posted', language: 'en', label: 'New message in a conversation' },
    { key: 'conversations.message_posted', language: 'ar', label: 'رسالة جديدة في محادثة' },
    {
      key: 'conversations.activity_request',
      language: 'en',
      label: 'Activity request, to the guardian',
    },
    { key: 'conversations.activity_request', language: 'ar', label: 'طلب أنشطة لولي الأمر' },
    {
      key: 'conversations.requested_report_ready',
      language: 'en',
      label: 'Requested progress report ready',
    },
    {
      key: 'conversations.requested_report_ready',
      language: 'ar',
      label: 'تقرير التقدم المطلوب جاهز',
    },
    { key: 'conversations.overdue', language: 'en', label: 'Overdue conversation' },
    { key: 'conversations.overdue', language: 'ar', label: 'محادثة متأخرة' },
    {
      key: 'conversations.member_added',
      language: 'en',
      label: 'Care team member added to a conversation',
    },
    {
      key: 'conversations.member_added',
      language: 'ar',
      label: 'إضافة عضو من فريق الرعاية إلى محادثة',
    },
    {
      key: 'iep.pending_objective_sent',
      language: 'en',
      label: 'Objective in own words waiting for a Supervisor',
    },
    {
      key: 'iep.pending_objective_sent',
      language: 'ar',
      label: 'هدف بصياغة خاصة بانتظار الاعتماد',
    },
    {
      key: 'iep.pending_objective_rejected',
      language: 'en',
      label: 'Objective in own words rejected',
    },
    { key: 'iep.pending_objective_rejected', language: 'ar', label: 'رفض هدف بصياغة خاصة' },
    {
      key: 'iep.suggestion_waiting',
      language: 'en',
      label: 'Suggestion for an IEP waiting for a Supervisor',
    },
    {
      key: 'iep.suggestion_waiting',
      language: 'ar',
      label: 'اقتراح لخطة تربوية فردية بانتظار القرار',
    },
    { key: 'catalog.own_text_waiting', language: 'en', label: 'Own text waiting for a decision' },
    { key: 'catalog.own_text_waiting', language: 'ar', label: 'نص خاص بانتظار القرار' },
    { key: 'diagnosis.report_expected', language: 'en', label: 'Medical report due' },
    { key: 'diagnosis.report_expected', language: 'ar', label: 'حلول موعد التقرير الطبي' },
    { key: 'diagnosis.report_uploaded', language: 'en', label: 'Report sent by a guardian' },
    { key: 'diagnosis.report_uploaded', language: 'ar', label: 'تقرير من ولي الأمر' },
    {
      key: 'diagnosis.report_upload_accepted',
      language: 'en',
      label: "Guardian's report accepted",
    },
    { key: 'diagnosis.report_upload_accepted', language: 'ar', label: 'قبول تقرير ولي الأمر' },
    {
      key: 'diagnosis.section_to_fill',
      language: 'en',
      label: 'Diagnosis section given to someone',
    },
    { key: 'diagnosis.section_to_fill', language: 'ar', label: 'إسناد قسم التشخيص' },
    { key: 'diagnosis.section_sent_back', language: 'en', label: 'Diagnosis section returned' },
    { key: 'diagnosis.section_sent_back', language: 'ar', label: 'إعادة قسم التشخيص' },
    {
      key: 'diagnosis.educational_diagnosis_submitted',
      language: 'en',
      label: 'Every diagnosis section signed',
    },
    {
      key: 'diagnosis.educational_diagnosis_submitted',
      language: 'ar',
      label: 'اكتمال توقيع أقسام التشخيص',
    },
    { key: 'diagnosis.sections_to_reassign', language: 'en', label: 'Sections to reassign' },
    { key: 'diagnosis.sections_to_reassign', language: 'ar', label: 'أقسام تحتاج إلى إعادة إسناد' },
    {
      key: 'diagnosis.educational_diagnosis_approved',
      language: 'en',
      label: 'Educational diagnosis approved, to the care team',
    },
    {
      key: 'diagnosis.educational_diagnosis_approved',
      language: 'ar',
      label: 'اعتماد التشخيص التربوي، لفريق الرعاية',
    },
    { key: 'diagnosis.review_date_reached', language: 'en', label: 'Review date reached' },
    { key: 'diagnosis.review_date_reached', language: 'ar', label: 'حلول تاريخ المراجعة' },
    { key: 'diagnosis.re_diagnosis_due', language: 'en', label: 'Re-diagnosis due' },
    { key: 'diagnosis.re_diagnosis_due', language: 'ar', label: 'حلول موعد إعادة التشخيص' },
    {
      key: 'diagnosis.medical_diagnosis_added',
      language: 'en',
      label: 'Medical diagnosis added after the approval',
    },
    {
      key: 'diagnosis.medical_diagnosis_added',
      language: 'ar',
      label: 'إضافة تشخيص طبي بعد الاعتماد',
    },
    {
      key: 'diagnosis.educational_diagnosis_to_read',
      language: 'en',
      label: 'Educational diagnosis approved, to the guardian',
    },
    {
      key: 'diagnosis.educational_diagnosis_to_read',
      language: 'ar',
      label: 'اعتماد التشخيص التربوي، لولي الأمر',
    },
    {
      key: 'diagnosis.part_shown',
      language: 'en',
      label: 'Part of the diagnosis shown to the guardian',
    },
    { key: 'diagnosis.part_shown', language: 'ar', label: 'إظهار جزء من التشخيص لولي الأمر' },
    {
      key: 'diagnosis.questions_from_school',
      language: 'en',
      label: 'Questions from the school, to the guardian',
    },
    {
      key: 'diagnosis.questions_from_school',
      language: 'ar',
      label: 'أسئلة من المدرسة، لولي الأمر',
    },
    {
      key: 'diagnosis.section_signed_again',
      language: 'en',
      label: 'Diagnosis section signed again',
    },
    {
      key: 'diagnosis.section_signed_again',
      language: 'ar',
      label: 'توقيع قسم التشخيص من جديد',
    },
    { key: 'iep.draft_created', language: 'en', label: 'Draft IEP created' },
    { key: 'iep.draft_created', language: 'ar', label: 'إنشاء مسودة خطة تربوية فردية' },
    { key: 'iep.edited', language: 'en', label: 'IEP edited' },
    { key: 'iep.edited', language: 'ar', label: 'تعديل خطة تربوية فردية' },
    {
      key: 'iep.activation_near',
      language: 'en',
      label: '"Activate by" date of an IEP near',
    },
    {
      key: 'iep.activation_near',
      language: 'ar',
      label: 'اقتراب موعد تفعيل خطة تربوية فردية',
    },
    {
      key: 'iep.report_published',
      language: 'en',
      label: 'Progress report published, to the guardians',
    },
    { key: 'iep.report_published', language: 'ar', label: 'نشر تقرير تقدم، لأولياء الأمر' },
    {
      key: 'iep.report_updated',
      language: 'en',
      label: 'Progress report updated, to the guardians',
    },
    { key: 'iep.report_updated', language: 'ar', label: 'تحديث تقرير تقدم، لأولياء الأمر' },
    {
      key: 'iep.report_withdrawn',
      language: 'en',
      label: 'Progress report withdrawn, to the guardians',
    },
    { key: 'iep.report_withdrawn', language: 'ar', label: 'سحب تقرير تقدم، لأولياء الأمر' },
    { key: 'iep.notice_started', language: 'en', label: 'End of an IEP near' },
    { key: 'iep.notice_started', language: 'ar', label: 'اقتراب نهاية خطة تربوية فردية' },
    {
      key: 'iep.review_reminder',
      language: 'en',
      label: 'End of term, an IEP can be reviewed',
    },
    {
      key: 'iep.review_reminder',
      language: 'ar',
      label: 'نهاية الفصل الدراسي، ويمكن مراجعة خطة تربوية فردية',
    },
    {
      key: 'iep.rule_met',
      language: 'en',
      label: 'Mastery rule of an objective met, waiting for a Supervisor',
    },
    {
      key: 'iep.rule_met',
      language: 'ar',
      label: 'تحقق قاعدة الإتقان لهدف، بانتظار تأكيد المشرف',
    },
    {
      key: 'iep.rule_no_longer_met',
      language: 'en',
      label: 'Mastery rule of a Mastered objective no longer met',
    },
    {
      key: 'iep.rule_no_longer_met',
      language: 'ar',
      label: 'قاعدة الإتقان لم تعد محقّقة لهدف متقن',
    },
    {
      key: 'iep.check_not_reached',
      language: 'en',
      label: 'Follow-up check that did not reach the target',
    },
    {
      key: 'iep.check_not_reached',
      language: 'ar',
      label: 'فحص متابعة لم يبلغ القيمة المستهدفة',
    },
    {
      key: 'iep.no_improvement',
      language: 'en',
      label: 'Objective that needs review: no improvement',
    },
    {
      key: 'iep.no_improvement',
      language: 'ar',
      label: 'هدف يحتاج إلى مراجعة: لا تحسّن',
    },
    {
      key: 'iep.no_session',
      language: 'en',
      label: 'Objective that needs review: no session',
    },
    {
      key: 'iep.no_session',
      language: 'ar',
      label: 'هدف يحتاج إلى مراجعة: بلا جلسات',
    },
    {
      key: 'iep.session_change_proposed',
      language: 'en',
      label: 'Change of a session waiting for a Supervisor',
    },
    {
      key: 'iep.session_change_proposed',
      language: 'ar',
      label: 'تعديل على جلسة بانتظار القرار',
    },
    { key: 'iep.session_change_accepted', language: 'en', label: 'Change of a session accepted' },
    { key: 'iep.session_change_accepted', language: 'ar', label: 'قبول تعديل على جلسة' },
    { key: 'iep.session_change_rejected', language: 'en', label: 'Change of a session rejected' },
    { key: 'iep.session_change_rejected', language: 'ar', label: 'رفض تعديل على جلسة' },
    {
      key: 'iep.session_left_open',
      language: 'en',
      label: 'Session left open too long, to who holds it and the Supervisors',
    },
    {
      key: 'iep.session_left_open',
      language: 'ar',
      label: 'جلسة بقيت مفتوحة مدة طويلة، لمن يعقدها وللمشرفين',
    },
    {
      key: 'iep.class_schedule_approved',
      language: 'en',
      label: 'Class Schedule approved, to the teachers',
    },
    {
      key: 'iep.class_schedule_approved',
      language: 'ar',
      label: 'اعتماد الجدول الأسبوعي للجلسات، للمعلمين',
    },
    {
      key: 'students.erasure_extended',
      language: 'en',
      label: 'Request for erasure extended, to the person who asked',
    },
    {
      key: 'students.erasure_extended',
      language: 'ar',
      label: 'تمديد مهلة طلب حذف البيانات، لمقدم الطلب',
    },
    {
      key: 'students.erasure_refused',
      language: 'en',
      label: 'Request for erasure refused, to the person who asked',
    },
    {
      key: 'students.erasure_refused',
      language: 'ar',
      label: 'رفض طلب حذف البيانات، لمقدم الطلب',
    },
    {
      key: 'students.erasure_approved',
      language: 'en',
      label: 'Data erased on request, to the person who asked',
    },
    {
      key: 'students.erasure_approved',
      language: 'ar',
      label: 'حذف البيانات بناءً على طلب، لمقدم الطلب',
    },
    {
      key: 'students.erasure_approved_medical_kept',
      language: 'en',
      label: 'Data erased on request but the medical records kept, to the person who asked',
    },
    {
      key: 'students.erasure_approved_medical_kept',
      language: 'ar',
      label: 'حذف البيانات بناءً على طلب مع بقاء السجلات الطبية، لمقدم الطلب',
    },
    {
      key: 'students.erasure_periods_ended',
      language: 'en',
      label: 'Students whose data was kept long enough, once a year',
    },
    {
      key: 'students.erasure_periods_ended',
      language: 'ar',
      label: 'طلاب انتهت مدة حفظ بياناتهم، مرة في السنة',
    },
    {
      key: 'iep.class_schedule_changed',
      language: 'en',
      label: 'Approved Class Schedule changed, to the teacher',
    },
    {
      key: 'iep.class_schedule_changed',
      language: 'ar',
      label: 'تعديل على جدول أسبوعي معتمد، للمعلم',
    },
    { key: 'iep.to_read', language: 'en', label: 'IEP shown to the guardian' },
    { key: 'iep.to_read', language: 'ar', label: 'إتاحة خطة تربوية فردية لولي الأمر' },
    {
      key: 'iep.news_to_read',
      language: 'en',
      label: 'Something new in an IEP, to the guardian',
    },
    {
      key: 'iep.news_to_read',
      language: 'ar',
      label: 'جديد في خطة تربوية فردية، لولي الأمر',
    },
    { key: 'iep.objectives_to_reassign', language: 'en', label: 'Objectives to reassign' },
    {
      key: 'iep.objectives_to_reassign',
      language: 'ar',
      label: 'أهداف تدريسية تحتاج إلى إعادة إسناد',
    },
    {
      key: 'iep.providers_to_set',
      language: 'en',
      label: 'IEP moved to another branch, providers to set',
    },
    {
      key: 'iep.providers_to_set',
      language: 'ar',
      label: 'انتقال خطة تربوية فردية إلى فرع آخر، بانتظار مقدّمي الخدمات',
    },
    { key: 'iep.student_left', language: 'en', label: 'Student with an open IEP left' },
    { key: 'iep.student_left', language: 'ar', label: 'مغادرة طالب وخطته التربوية الفردية قائمة' },
    {
      key: 'iep.eligibility_changed',
      language: 'en',
      label: 'Re-diagnosis other than Eligible, with an Active IEP',
    },
    {
      key: 'iep.eligibility_changed',
      language: 'ar',
      label: 'إعادة تشخيص بنتيجة غير «مؤهل» والخطة التربوية الفردية مفعّلة',
    },
    {
      key: 'iep.class_accommodations',
      language: 'en',
      label: 'New or changed accommodations, to the teachers of the group',
    },
    {
      key: 'iep.class_accommodations',
      language: 'ar',
      label: 'تسهيلات جديدة أو متغيّرة، لمعلمي المجموعة',
    },
  ])('names $key ($language)', ({ key, language, label }) => {
    const notifications = language === 'ar' ? ar : en;
    TestBed.configureTestingModule({
      imports: [
        TemplatesPage,
        TranslocoTestingModule.forRoot({
          langs: { [language]: { notifications } },
          translocoConfig: { availableLangs: [language], defaultLang: language },
        }),
      ],
      providers: [
        provideTheme(),
        {
          provide: NotificationsApi,
          useValue: { templates: () => of([{ ...template, key }]) },
        },
        { provide: NotificationService, useValue: {} },
      ],
    });
    const fixture = TestBed.createComponent(TemplatesPage);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.key')?.textContent?.trim()).toBe(label);
  });

  /** What the API fills, in one template or another. */
  const FILLED =
    'student number link code minutes grade group branch what title reason date outcome from to count requested due until user by'.split(
      ' ',
    );
  it.each([ar, en])('lists every placeholder that the API fills, and no other', ({ templates }) => {
    const listed = templates.placeholders.match(/\{\w+\}/g)!;
    expect(listed.sort()).toEqual(FILLED.map((name) => `{${name}}`).sort());
  });
});
