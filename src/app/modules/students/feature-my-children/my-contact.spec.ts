import { expectFocusOn } from '@shared/testing';
import { UNAVAILABLE, openPart } from '../testing';
import { MyContactPage } from './my-contact';

const contact = {
  ...{ email: 'khalid@parents.test', emailConfirmed: true, phone: '+966551234567' },
  ...{ alternatePhone: null, homePhone: null, workPhone: null, address: null },
};

describe('the contact details of a guardian', () => {
  async function open() {
    const page = await openPart(MyContactPage, [], () => ({}));
    const answer = async (body: object | null, refused?: object) => {
      page.http.expectOne('/api/v1/identity/me/contact').flush(body, refused);
      await page.settle();
    };
    return { ...page, answer };
  }

  it('can be changed once they are read', async () => {
    const { el, answer } = await open();
    expect(el.querySelector('app-skeleton')).not.toBeNull();
    expect(el.querySelector('form')).toBeNull();
    await answer(contact);
    expect(el.querySelector<HTMLInputElement>('#my-email')!.value).toBe('khalid@parents.test');
  });

  it('can be read again when that failed', async () => {
    const { el, answer, settle } = await open();
    await answer(null, UNAVAILABLE);
    expect(el.querySelector('form')).toBeNull();
    const again = el.querySelector<HTMLButtonElement>('app-load-failed button')!;
    again.focus();
    again.click();
    await settle();
    expect(expectFocusOn('students.myContact.title').tagName).toBe('H1');
    await answer(contact);
    expect(el.querySelector<HTMLInputElement>('#my-email')!.value).toBe('khalid@parents.test');
  });
});
