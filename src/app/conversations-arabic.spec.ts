import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { BranchInbox } from '@modules/conversations/feature-branch-inbox/branch-inbox';
import { ResponseTimeDialog } from '@modules/conversations/feature-branch-inbox/response-time-dialog';
import { ConversationPage } from '@modules/conversations/feature-conversation/conversation';
import { AddMemberDialog } from '@modules/conversations/feature-conversation/add-member-dialog';
import { AddedConversations } from '@modules/conversations/feature-added-conversations/added-conversations';
import { AskQuestion } from '@modules/conversations/feature-my-conversations/ask-question';
import { NewActivityRequest } from '@modules/conversations/feature-activity-request/new-activity-request';
import { NewConversation } from '@modules/conversations/feature-new-conversation/new-conversation';
import { ConversationAudit } from '@modules/conversations/feature-audit/conversation-audit';
import {
  activityOffer,
  activityRequest,
  auditEntries,
  buttonIn,
  conversation,
  descriptionOf,
  fileOf,
  historyEntries,
  item,
  omar,
  omarAdded,
  omarRemoved,
  pageOf,
  photo,
  render,
  report,
  student,
  stubObjectUrls,
} from '@modules/conversations/testing';
import { of, throwError } from 'rxjs';
import root from '../../public/i18n/ar.json';
import conversations from '../../public/i18n/conversations/ar.json';

const NO_GUARDIAN = 'conversations.questions.no_guardian';

// Here and not beside the screens, because files in a module may not reach the real translations outside it.
describe('conversations screens in Arabic, with the real translations', () => {
  const arabic = { language: 'ar' as const, translations: { ...root, conversations } };
  const layan = { studentId: 's1', fullNameAr: 'ليان أحمد', fullNameEn: 'Layan Ahmed' };

  function expectArabic(el: HTMLElement) {
    expect(document.documentElement.dir).toBe('rtl');
    // A key without a translation would show as itself.
    expect(el.textContent).not.toMatch(/(conversations|common|table)\.\w/);
  }

  it('shows a conversation', async () => {
    const { el } = await render(ConversationPage, {
      ...arabic,
      permissions: ['students.my_children.view'],
      inputs: { id: 'c1' },
      api: { conversation: () => of(conversation), myChildren: () => of([layan]) },
    });

    expectArabic(el);
    expect(el.querySelector('app-page-header')!.textContent).toContain('ليان أحمد');
    expect(el.querySelector('app-conversation-status')!.textContent).toContain('بانتظار ردك');
    const messages = [...el.querySelectorAll('.messages > li')].map((m) => m.textContent!);
    expect(messages[0]).toContain('أحمد علي');
    expect(messages[0]).toContain('ولي الأمر');
    expect(messages[1]).toContain('مشرف التربية الخاصة');
    expect(el.querySelector('label[for="reply"]')!.textContent).toContain('ردك');
    expect(el.querySelector('button[type="submit"]')!.textContent).toContain('إرسال');
  });

  it('shows a Supervisor who is online, who read and who is typing', async () => {
    const at = '2026-12-22T09:00:00Z';
    const ahmed = { userId: 'u1', name: 'أحمد علي', nameEn: 'Ahmed Ali' };
    const hind = { userId: 'u3', name: 'هند سالم', nameEn: null };
    const [question, answer] = conversation.messages;
    const { el, live, settle } = await render(ConversationPage, {
      ...arabic,
      userId: 'u2',
      inputs: { id: 'c1' },
      api: {
        conversation: () =>
          of({
            ...conversation,
            presence: [
              { ...ahmed, isOnline: true, lastSeenAt: null },
              { ...hind, isOnline: false, lastSeenAt: at },
              { userId: 'u4', name: 'نورة فهد', nameEn: null, isOnline: false, lastSeenAt: null },
            ],
            messages: [question, { ...answer, readBy: [{ ...ahmed, readAt: at }] }],
          }),
      },
    });
    const typing = { conversationId: 'c1', role: 'Guardian' as const, forSeconds: 60 };
    const line = () =>
      el
        .querySelector('app-typing-line')!
        .textContent!.replace(/[\u2068\u2069]/g, '')
        .trim();
    live.send({ name: 'typing', data: { ...typing, ...ahmed } });
    await settle();
    expect(line()).toBe('جارٍ الكتابة: أحمد علي');
    live.send({ name: 'typing', data: { ...typing, ...hind } });
    await settle();
    expect(line()).toBe('جارٍ الكتابة: أحمد علي وهند سالم');

    expectArabic(el);
    const people = [...el.querySelectorAll('app-presence-list p')].map((p) => p.textContent);
    expect(people[0]).toMatch(/أحمد علي\s*متصل الآن/);
    expect(people[1]).toMatch(/هند سالم\s*آخر ظهور\s*22\/12\/2026 12:00/);
    expect(people[2]).toMatch(/نورة فهد\s*لم يظهر بعد/);
    expect(el.querySelector('.read')!.textContent).toMatch(
      /تمت القراءة: .أحمد علي.\s*22\/12\/2026 12:00/,
    );
  });

  it('tells a guardian of a new message, of the Supervisor who is typing, and of the connection', async () => {
    let stored = conversation;
    const { el, live, settle } = await render(ConversationPage, {
      ...arabic,
      userId: 'u1',
      permissions: ['students.my_children.view'],
      inputs: { id: 'c1' },
      api: { conversation: () => of(stored), myChildren: () => of([layan]) },
    });
    live.send({
      name: 'typing',
      data: { conversationId: 'c1', role: 'Supervisor', forSeconds: 60 },
    });
    live.problem.set('down');
    await settle();
    expect(el.querySelector('app-typing-line')!.textContent!.trim()).toBe(
      'مشرف التربية الخاصة يكتب الآن',
    );
    expect(el.querySelector('app-live-notice')!.textContent!.trim()).toBe(
      'قد لا تظهر الرسائل الجديدة فورًا.',
    );
    live.problem.set('elsewhere');
    await settle();
    expect(el.querySelector('app-live-notice')!.textContent).toContain(
      'تستمر التحديثات المباشرة في نافذة أخرى.',
    );
    expect(buttonIn(el, 'المتابعة هنا')).toBeDefined();

    // Everything is below a screen without height.
    const height = vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(0);
    const add = async (id: string) => {
      const count = stored.messages.length + 1;
      stored = {
        ...stored,
        messages: [...stored.messages, { ...conversation.messages[1], id, text: 'نص' }],
      };
      live.send({
        name: 'messagePosted',
        data: { conversationId: 'c1', messageId: id, lastMessageAt: '2026-12-22T09:00:00Z' },
      });
      await vi.waitFor(async () => {
        await settle();
        expect(el.querySelectorAll('.messages > li')).toHaveLength(count);
      });
    };
    await add('m3');
    expect(buttonIn(el, 'الانتقال إلى الرسائل الجديدة')).toBeDefined();
    await vi.waitFor(() =>
      expect(document.querySelector('.cdk-live-announcer-element')?.textContent).toMatch(
        /رسالة جديدة من .سارة خالد./,
      ),
    );
    await add('m4');
    expect(buttonIn(el, 'الانتقال إلى الرسائل الجديدة')).toBeDefined();
    expectArabic(el);
    height.mockRestore();
  });

  it('shows the form to ask a question', async () => {
    const { el, submit } = await render(AskQuestion, {
      ...arabic,
      api: { myChildren: () => of([layan]) },
    });
    await submit();

    expectArabic(el);
    expect(el.querySelector('h1')!.textContent).toBe('اطرح سؤالًا');
    expect(el.querySelector('mat-select')!.textContent).toContain('ليان أحمد');
    expect(el.querySelector('label[for="question-title"]')!.textContent).toContain('عنوان قصير');
    expect(el.querySelector('label[for="question-message"]')!.textContent).toContain('رسالتك');
    expect(el.querySelector('[role="alert"]')!.textContent).toContain('هذا الحقل مطلوب.');
    expect(el.querySelector('button[type="submit"]')!.textContent).toContain('إرسال السؤال');
  });

  it('shows files, edited, deleted and hidden messages, and what may be done to them', async () => {
    stubObjectUrls();
    const [mine, theirs] = conversation.messages;
    const gone = { text: null, attachments: [] };
    const { el, press } = await render(ConversationPage, {
      ...arabic,
      userId: 'u1',
      inputs: { id: 'c1' },
      api: {
        conversation: () =>
          of({
            ...conversation,
            canHideMessages: true,
            canReadAudit: true,
            messages: [
              {
                ...mine,
                state: 'Edited',
                editedAt: '2026-12-22T09:00:00Z',
                attachments: [photo, report],
              },
              { ...theirs, id: 'm3', state: 'Deleted', ...gone },
              { ...mine, id: 'm4', state: 'Hidden', ...gone },
            ],
          }),
        attachment: () => of(new Blob()),
        delete: () =>
          throwError(() => ({ status: 403, code: 'conversations.messages.not_author', title: '' })),
      },
    });

    expectArabic(el);
    const messages = [...el.querySelectorAll<HTMLElement>('.messages > li')];
    expect(messages[0].textContent).toContain('عُدّلت');
    expect(messages[0].textContent).toContain('1.5 ميجابايت');
    expect(messages[0].textContent).toContain('200 كيلوبايت');
    for (const action of ['فتح homework.png', 'تنزيل', 'تعديل', 'حذف', 'إخفاء']) {
      expect(buttonIn(messages[0], action), action).toBeDefined();
    }
    expect(messages[1].textContent).toContain('رسالة محذوفة');
    expect(messages[2].textContent).toContain('رسالة مخفية');
    expect(buttonIn(el, 'سجل التغييرات')).toBeDefined();

    // The app's own confirm dialog, in Arabic too.
    buttonIn(messages[0], 'حذف')!.click();
    const dialog = await vi.waitFor(() => {
      const found = document.querySelector<HTMLElement>('mat-dialog-container');
      expect(found?.textContent).toContain('حذف رسالتك؟');
      return found!;
    });
    expect(dialog.textContent).toContain('رسالة محذوفة');
    expect(dialog.textContent).toContain('تحتفظ المدرسة بالنص في سجلها');
    expect(dialog.textContent).toContain('لا يمكنك استعادتها.');
    await press('حذف', dialog);
    await vi.waitFor(() =>
      expect(messages[0].querySelector('[role="alert"]')?.textContent).toContain(
        'لا يمكن تعديل الرسالة أو حذفها إلا لمن كتبها.',
      ),
    );
    expectArabic(el);
  });

  it('says in Arabic which file was refused and why', async () => {
    const { el, pick } = await render(AskQuestion, {
      ...arabic,
      api: { myChildren: () => of([layan]) },
    });
    expect(el.querySelector('app-attachment-picker')!.textContent).toContain('حتى 5 ملفات');
    await pick(
      fileOf('photo.png', 'image/png', 6 * 1024 * 1024),
      fileOf('letter.docx', 'application/msword'),
      ...Array.from({ length: 6 }, (_, i) => fileOf(`${i}.png`, 'image/png')),
    );

    expectArabic(el);
    const refused = el.querySelector('app-attachment-picker [role="alert"]')!.textContent;
    expect(refused).toMatch(/لم يُرفق .photo\.png.: حجمه أكبر من 5 ميجابايت/);
    expect(refused).toMatch(/لم يُرفق .letter\.docx.: يمكن إرسال الصور/);
    for (const format of ['WebP', 'PDF', 'M4A', 'Ogg', 'MOV']) expect(refused).toContain(format);
    expect(refused).toContain('الحد الأقصى 5 ملفات');
    expect(buttonIn(el, 'إزالة 0.png')).toBeDefined();
  });

  it('shows the audit', async () => {
    const { el } = await render(ConversationAudit, {
      ...arabic,
      inputs: { id: 'c1' },
      api: { audit: () => of(auditEntries) },
    });

    expectArabic(el);
    expect(el.querySelector('h1')!.textContent).toBe('سجل تغييرات المحادثة');
    expect([...el.querySelectorAll('th')].map((th) => th.textContent!.trim())).toEqual([
      'الوقت',
      'بواسطة',
      'التغيير',
      'النص السابق',
      'النص الجديد',
      'الملفات',
    ]);
    const rows = [...el.querySelectorAll('tbody tr')].map((row) => row.textContent);
    expect(rows[0]).toContain('أحمد علي');
    expect(rows[0]).toContain('تعديل');
    expect(rows[1]).toContain('إخفاء');
    const above = [...el.querySelectorAll('app-page-header nav a')];
    expect(above.map((a) => a.textContent!.trim())).toEqual(['صندوق محادثات الفرع', 'المحادثة']);
  });

  it('shows the branch inbox', async () => {
    const { el } = await render(BranchInbox, {
      ...arabic,
      api: { branchInbox: () => of(pageOf(item)) },
    });

    expectArabic(el);
    expect(el.querySelector('h1')!.textContent).toBe('صندوق محادثات الفرع');
    expect(el.querySelector('app-page-header')!.textContent).toContain('الرياض');
    expect([...el.querySelectorAll('th')].map((th) => th.textContent!.trim())).toEqual([
      'العنوان',
      'الطالب',
      'النوع',
      'الحالة',
      'آخر رسالة',
    ]);
    const row = el.querySelector('tbody tr')!.textContent;
    expect(row).toContain('ليان أحمد');
    expect(row).toContain('سؤال');
    expect(row).toContain('بانتظار رد المشرف');
  });

  it('shows a guardian a closed conversation, and that writing opens it again', async () => {
    const { el } = await render(ConversationPage, {
      ...arabic,
      permissions: ['students.my_children.view'],
      inputs: { id: 'c1' },
      api: {
        conversation: () => of({ ...conversation, status: 'Closed' }),
        myChildren: () => of([layan]),
      },
    });

    expectArabic(el);
    expect(el.querySelector('app-conversation-status')!.textContent).toBe('مغلقة');
    expect(el.querySelector('form')!.textContent).toContain(
      'هذه المحادثة مغلقة. إرسال رسالة يفتحها من جديد.',
    );
    expect(buttonIn(el, 'إغلاق المحادثة')).toBeUndefined();
  });

  it('lets a Supervisor close a conversation, and says why it was not closed', async () => {
    const code = 'conversations.conversations.closing_not_allowed';
    const { el, press, settle } = await render(ConversationPage, {
      ...arabic,
      inputs: { id: 'c1' },
      api: {
        conversation: () => of({ ...conversation, canClose: true }),
        close: () => throwError(() => ({ status: 403, code, title: '' })),
      },
    });
    buttonIn(el, 'إغلاق المحادثة')!.click();
    const dialog = await vi.waitFor(() => {
      const found = document.querySelector<HTMLElement>('mat-dialog-container');
      expect(found?.textContent).toContain('إغلاق هذه المحادثة؟');
      return found!;
    });
    expectArabic(dialog);
    expect(dialog.textContent).toContain('وتُفتح من جديد إذا كتب فيها ولي الأمر.');
    await press('إغلاق المحادثة', dialog);
    await vi.waitFor(async () => {
      await settle();
      expect(el.querySelector('[role="alert"]')?.textContent).toBe('لا يمكنك إغلاق هذه المحادثة.');
    });
    expectArabic(el);
    document.querySelectorAll('.cdk-overlay-container').forEach((o) => o.remove());
  });

  it('shows the branch inbox with overdue, closed and hidden conversations', async () => {
    const { el } = await render(BranchInbox, {
      ...arabic,
      api: {
        branchInbox: () =>
          of(
            pageOf(
              { ...item, isOverdue: true },
              { ...item, id: 'c2', status: 'Closed', isOverdue: false },
              { ...item, id: 'c3', isHidden: true, isOverdue: false },
            ),
          ),
      },
    });

    expectArabic(el);
    const labels = [...el.querySelectorAll('tbody tr.mat-mdc-row')].map((row) =>
      [...row.querySelectorAll('.tag')].map((tag) => tag.textContent!.trim()),
    );
    expect(labels).toEqual([['بانتظار رد المشرف', 'متأخرة'], ['مغلقة'], ['محادثة مخفية']]);
  });

  it('shows the response time, what empty means, and what is refused', async () => {
    const { el, type, submit } = await render(ResponseTimeDialog, {
      ...arabic,
      api: {
        responseTime: () => of({ workingDays: 2, version: 1 }),
        setResponseTime: () =>
          throwError(() => ({ status: 409, code: 'common.concurrency_conflict', title: '' })),
      },
      providers: [{ provide: MatDialogRef, useValue: { close: vi.fn() } }],
    });

    expectArabic(el);
    expect(el.querySelector('h2')!.textContent).toBe('مهلة الرد');
    expect(el.textContent).toContain('تنطبق على المدرسة كلها، لا على هذا الفرع وحده.');
    expect(el.querySelector('label')!.textContent!.trim()).toBe('مهلة الرد (أيام عمل)');
    expect(el.querySelector('.hint')!.textContent).toBe(
      'إذا تُرك الحقل فارغًا، فلن تصبح أي محادثة متأخرة',
    );
    expect(buttonIn(el, 'حفظ')).toBeDefined();
    expect(buttonIn(el, 'إلغاء')).toBeDefined();

    type('#working-days', '0');
    await submit();
    expect(el.querySelector('[role="alert"]')!.textContent).toBe(
      'أدخل عددًا صحيحًا، 1 أو أكثر، أو اترك الحقل فارغًا.',
    );
    type('#working-days', '3');
    await submit();
    expect(el.querySelector('.alert')!.textContent).toContain(
      'غيّر شخص آخر مهلة الرد. تظهر الآن أحدث قيمة، ويمكنك تغييرها مرة أخرى ثم حفظها.',
    );
    expectArabic(el);
  });

  it('shows the care team members, the lines about them and their messages', async () => {
    const { el } = await render(ConversationPage, {
      ...arabic,
      inputs: { id: 'c1' },
      api: {
        conversation: () =>
          of({
            ...conversation,
            canManageMembers: true,
            members: [omar],
            lines: [omarAdded, omarRemoved],
            messages: [
              ...conversation.messages,
              {
                ...conversation.messages[1],
                id: 'm3',
                author: omar.user,
                authorRole: 'CareTeamMember',
              },
            ],
          }),
      },
    });
    expectArabic(el);
    const members = el.querySelector<HTMLElement>('app-member-list')!;
    expect(members.textContent).toMatch(/أُضيف بواسطة .سارة خالد./);
    expect(members.textContent).toContain('قراءة فقط');
    expect(buttonIn(members, 'السماح بالكتابة')).toBeDefined();
    const lines = [...el.querySelectorAll('app-conversation-line')].map((line) => line.textContent);
    expect(lines[0]).toMatch(
      /تمت إضافة .عمر علي. \(فريق الرعاية\) إلى المحادثة بواسطة .سارة خالد./,
    );
    expect(lines[1]).toMatch(/تمت إزالة .عمر علي./);
    expect(el.querySelectorAll('.messages .by')[2].textContent).toContain('عضو فريق الرعاية');

    buttonIn(members, 'إزالة')!.click();
    const dialog = await vi.waitFor(() => {
      const found = document.querySelector<HTMLElement>('mat-dialog-container');
      expect(found?.textContent).toMatch(/إزالة .عمر علي.؟/);
      return found!;
    });
    expectArabic(dialog);
    document.querySelectorAll('.cdk-overlay-container').forEach((o) => o.remove());
  });

  it('shows how to add a care team member, and that nobody is left to add', async () => {
    const { el, submit } = await render(AddMemberDialog, {
      ...arabic,
      api: { memberCandidates: () => of([]) },
      providers: [
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
        { provide: MAT_DIALOG_DATA, useValue: 'c1' },
      ],
    });
    expect(el.textContent).toContain('لا يوجد عضو آخر في فريق الرعاية يمكن إضافته');
    await submit();
    expectArabic(el);
  });

  it('shows a guardian the activities, and marks one done', async () => {
    stubObjectUrls();
    const { el, press } = await render(ConversationPage, {
      ...arabic,
      isGuardian: true,
      inputs: { id: 'c1' },
      api: {
        conversation: () => of(activityRequest),
        myChildren: () => of([]),
        attachment: () => of(new Blob(['x'])),
      },
    });
    expect(document.documentElement.dir).toBe('rtl');
    expect(el.querySelector('app-activity-item .by')!.textContent).toMatch(/أنجزه .أحمد علي./);
    expect(buttonIn(el, 'تراجع')).toBeDefined();
    expect(el.querySelector('app-conversation-line')!.textContent).toMatch(
      /تم إنجاز النشاط بواسطة .أحمد علي.: .ينظر إلى الناس./,
    );
    await press('تم');
    expect(buttonIn(el, 'تأكيد الإنجاز')).toBeDefined();
    expectArabic(el);
  });

  it('shows a Supervisor the form of an activity request', async () => {
    const { el, settle, submit } = await render(NewActivityRequest, {
      ...arabic,
      inputs: { studentId: 's1' },
      api: { activityOffer: () => of(activityOffer) },
    });
    await submit();
    expectArabic(el);
    el.querySelectorAll<HTMLElement>('mat-checkbox input')[1].click();
    await settle();
    expectArabic(el);
  });

  it('shows a Supervisor the form of a new conversation, and why it cannot be started', async () => {
    const { el, submit } = await render(NewConversation, {
      ...arabic,
      inputs: { studentId: 's1' },
      api: {
        studentToWriteAbout: () => of(student),
        start: () => throwError(() => ({ status: 409, code: NO_GUARDIAN })),
      },
    });
    await submit();
    expectArabic(el);
    expect(el.querySelector('h1')!.textContent).toBe('محادثة جديدة');

    TestBed.resetTestingModule();
    for (const { code, text } of [
      { code: NO_GUARDIAN, text: 'لا يستطيع أي ولي أمر لهذا الطالب تسجيل الدخول' },
      { code: 'conversations.questions.portal_closed', text: 'بوابة ولي الأمر مغلقة' },
      { code: 'conversations.questions.student_left', text: 'لم يعد الطالب في المدرسة' },
      { code: 'conversations.conversations.student_suspended', text: 'الطالب موقوف' },
    ]) {
      const refused = await render(NewConversation, {
        ...arabic,
        inputs: { studentId: 's1' },
        api: { studentToWriteAbout: () => throwError(() => ({ status: 409, code })) },
      });
      expect(refused.el.querySelector('[role=alert]')!.textContent).toContain(text);
      TestBed.resetTestingModule();
    }
  });

  it('shows a care team member the conversations they were added to', async () => {
    const { el } = await render(AddedConversations, {
      ...arabic,
      api: { added: () => of(pageOf(item)) },
    });
    expectArabic(el);
    expect(el.querySelector('h1')!.textContent).toBe('المحادثات التي أُضفت إليها');
  });

  it('shows a hidden conversation as such, and who moved and hid it in its audit', async () => {
    const { el } = await render(ConversationPage, {
      ...arabic,
      inputs: { id: 'c1' },
      api: { conversation: () => of({ ...conversation, isHidden: true, canActOnHistory: true }) },
    });
    expectArabic(el);
    expect(el.querySelector('.hidden')!.textContent).toMatch(
      /محادثة مخفية.*ولا يمكن إظهارها من جديد/s,
    );
  });

  it('shows who moved and hid a conversation, and why', async () => {
    const { el } = await render(ConversationAudit, {
      ...arabic,
      inputs: { id: 'c1' },
      api: { audit: () => of(historyEntries) },
    });
    expectArabic(el);
    const [moved, hidden] = [...el.querySelectorAll('tbody tr')].map((row) => row.textContent);
    expect(moved).toMatch(/نقل المحادثة من .ليان أحمد. إلى .يوسف أحمد./);
    expect(moved).toContain('Opened on the wrong child');
    expect(hidden).toContain('إخفاء المحادثة كاملة');
  });

  it.each([
    ['إخفاء المحادثة', /«.Homework help.» عن .ليان.*لا يمكن التراجع عن ذلك/],
    ['نقل إلى طالب آخر', /الآن عن .ليان أحمد.\..*قراءة سجلها كاملًا/],
  ])('says before "%s" what it means, and why it was refused', async (action, warning) => {
    const refused = () =>
      throwError(() => ({ status: 409, code: 'common.concurrency_conflict', title: '' }));
    const { el, settle } = await render(ConversationPage, {
      ...arabic,
      inputs: { id: 'c1' },
      api: {
        conversation: () => of({ ...conversation, canActOnHistory: true }),
        moveCandidates: () => of([]),
        hideConversation: refused,
      },
    });
    buttonIn(el, action)!.click();
    const dialog = await vi.waitFor(() => {
      const found = document.querySelector<HTMLElement>('mat-dialog-container');
      expect(found?.textContent).toMatch(warning);
      return found!;
    });
    // A screen reader says it when the dialog opens.
    expect(descriptionOf(dialog)).toMatch(warning);
    expectArabic(dialog);
    const reason = dialog.querySelector('textarea')!;
    reason.value = 'Mistake';
    reason.dispatchEvent(new Event('input'));
    dialog.querySelector<HTMLElement>('[type="submit"]')!.click();
    await settle();
    expect(dialog.querySelector('[role="alert"]')).not.toBeNull();
    expectArabic(dialog);
    document.querySelectorAll('.cdk-overlay-container').forEach((o) => o.remove());
  });

  it('tells a guardian why they cannot write about a student who left', async () => {
    const { el } = await render(ConversationPage, {
      ...arabic,
      permissions: ['students.my_children.view'],
      isGuardian: true,
      inputs: { id: 'c1' },
      api: {
        conversation: () => of({ ...conversation, canWrite: false }),
        myChildren: () => of([]),
      },
    });
    expectArabic(el);
    expect(el.textContent).toContain('لأن الطالب لم يعد في المدرسة.');
  });
});
