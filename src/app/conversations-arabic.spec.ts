import { BranchInbox } from '@modules/conversations/feature-branch-inbox/branch-inbox';
import { ConversationPage } from '@modules/conversations/feature-conversation/conversation';
import { AskQuestion } from '@modules/conversations/feature-my-conversations/ask-question';
import { conversation, item, pageOf, render } from '@modules/conversations/testing';
import { of } from 'rxjs';
import root from '../../public/i18n/ar.json';
import conversations from '../../public/i18n/conversations/ar.json';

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
    const messages = [...el.querySelectorAll('li')].map((m) => m.textContent!);
    expect(messages[0]).toContain('أحمد علي');
    expect(messages[0]).toContain('ولي الأمر');
    expect(messages[1]).toContain('مشرف التربية الخاصة');
    expect(el.querySelector('label[for="reply"]')!.textContent).toContain('ردك');
    expect(el.querySelector('button[type="submit"]')!.textContent).toContain('إرسال');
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
});
