import { Route, Routes } from '@angular/router';
import { TRANSLOCO_SCOPE } from '@jsverse/transloco';
import arRoot from '../../public/i18n/ar.json';
import arCatalog from '../../public/i18n/catalog/ar.json';
import enCatalog from '../../public/i18n/catalog/en.json';
import arConfiguration from '../../public/i18n/configuration/ar.json';
import enConfiguration from '../../public/i18n/configuration/en.json';
import arConversations from '../../public/i18n/conversations/ar.json';
import enConversations from '../../public/i18n/conversations/en.json';
import arDiagnosis from '../../public/i18n/diagnosis/ar.json';
import enDiagnosis from '../../public/i18n/diagnosis/en.json';
import arEducation from '../../public/i18n/education/ar.json';
import enEducation from '../../public/i18n/education/en.json';
import enRoot from '../../public/i18n/en.json';
import arIdentity from '../../public/i18n/identity/ar.json';
import enIdentity from '../../public/i18n/identity/en.json';
import arIep from '../../public/i18n/iep/ar.json';
import enIep from '../../public/i18n/iep/en.json';
import arNotifications from '../../public/i18n/notifications/ar.json';
import enNotifications from '../../public/i18n/notifications/en.json';
import arOrganization from '../../public/i18n/organization/ar.json';
import enOrganization from '../../public/i18n/organization/en.json';
import arStudents from '../../public/i18n/students/ar.json';
import enStudents from '../../public/i18n/students/en.json';
import { partsOf, titleOf } from '@core';
import { routes } from './app.routes';

const ar: object = {
  ...arRoot,
  catalog: arCatalog,
  configuration: arConfiguration,
  conversations: arConversations,
  diagnosis: arDiagnosis,
  education: arEducation,
  identity: arIdentity,
  iep: arIep,
  notifications: arNotifications,
  organization: arOrganization,
  students: arStudents,
};
const en: object = {
  ...enRoot,
  catalog: enCatalog,
  configuration: enConfiguration,
  conversations: enConversations,
  diagnosis: enDiagnosis,
  education: enEducation,
  identity: enIdentity,
  iep: enIep,
  notifications: enNotifications,
  organization: enOrganization,
  students: enStudents,
};

interface Page {
  address: string;
  title: Route['title'];
  /** The modules whose texts are there when the page opens. */
  scopes: string[];
}

function scopesOf(route: Route): string[] {
  const own = [route.providers ?? []].flat(Infinity) as { provide?: unknown; useValue?: string }[];
  return own.filter((p) => p.provide === TRANSLOCO_SCOPE).map((p) => p.useValue!);
}

/** Every page of the app, with the title of its own route: one from a route above would be that of another page. */
async function pages(tree: Routes, above = '', given: string[] = []): Promise<Page[]> {
  const found = await Promise.all(
    tree.map(async (route): Promise<Page[]> => {
      if (route.redirectTo !== undefined) return [];
      const address = [above, route.path].filter(Boolean).join('/');
      const scopes = [...given, ...scopesOf(route)];
      const below = route.children ?? ((await route.loadChildren?.()) as Routes | undefined);
      return below ? pages(below, address, scopes) : [{ address, title: route.title, scopes }];
    }),
  );
  return found.flat();
}

const textOf = (texts: object, key: string): unknown =>
  key.split('.').reduce<unknown>((part, name) => (part as Record<string, unknown>)?.[name], texts);

const all = await pages(routes);
const titleAt = (address: string, texts: object) =>
  all
    .filter((page) => page.address === address)
    .map(({ title }) =>
      titleOf(...partsOf(String(title)).map((key) => String(textOf(texts, key)))),
    );

describe('the title of the browser tab', () => {
  it.each(all)('is given by the route: /$address', ({ title, scopes }) => {
    expect(title).toEqual(expect.any(String));
    for (const key of partsOf(String(title))) {
      // A text with a value to fill in would show the mark. No value is given: it could be the name of a person.
      expect(textOf(ar, key)).toMatch(/^[^{}]+$/);
      expect(textOf(en, key)).toMatch(/^[^{}]+$/);
      expect([...scopes, ...Object.keys(enRoot)]).toContain(key.split('.')[0]);
    }
  });

  it.each([
    ['auth/sign-in', 'Sign in', 'تسجيل الدخول'],
    ['**', 'Page not found', 'الصفحة غير موجودة'],
    ['home', 'Home', 'الرئيسية'],
    ['students', 'Students', 'الطلاب'],
    ['students/:id', 'Student file', 'ملف الطالب'],
    ['my-children/:id', 'Student file', 'ملف الطالب'],
    ['education/stages/:id/edit', 'Edit · Stage', 'تعديل · مرحلة'],
  ])('says what kind of page it is: /%s', (address, english, arabic) => {
    expect(titleAt(address, en)).toEqual([english]);
    expect(titleAt(address, ar)).toEqual([arabic]);
  });
});
