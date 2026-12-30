import ar from '../../../../public/i18n/ar.json';
import en from '../../../../public/i18n/en.json';
import { unsavedChangesGuard } from '../guards/unsaved-changes.guard';
import {
  DefinitionScreenConfig,
  apiErrorKey,
  definitionRoutes,
  inlineApiErrorKey,
} from './definition-config';

describe('apiErrorKey', () => {
  it('keeps validation codes and moves common codes under definitions.errors', () => {
    expect(apiErrorKey('validation.required')).toBe('validation.required');
    expect(apiErrorKey('common.forbidden')).toBe('definitions.errors.forbidden');
  });

  it('has a message in both languages for a duplicate', () => {
    expect(apiErrorKey('common.duplicate')).toBe('definitions.errors.duplicate');
    expect(ar.definitions.errors.duplicate).toBeTruthy();
    expect(en.definitions.errors.duplicate).toBeTruthy();
  });

  it('has one message for an answer without a code of its own', () => {
    expect(apiErrorKey('unexpected')).toBe('errors.unexpected');
    expect(ar.errors.unexpected).toBeTruthy();
    expect(en.errors.unexpected).toBeTruthy();
  });

  it('maps a generic engine code of any type to one shared message', () => {
    expect(apiErrorKey('catalog.skills.code_taken')).toBe('definitions.errors.code_taken');
    expect(apiErrorKey('education.stages.in_use')).toBe('definitions.errors.in_use');
  });

  it("maps a module's own codes to that module's errors", () => {
    expect(apiErrorKey('catalog.skills.prerequisite_cycle')).toBe(
      'catalog.errors.skills.prerequisite_cycle',
    );
    expect(apiErrorKey('education.calendar.current_exists')).toBe(
      'education.errors.calendar.current_exists',
    );
  });

  it('keeps module-specific messages for codes that look generic', () => {
    expect(apiErrorKey('education.groups.code_taken')).toBe('education.errors.groups.code_taken');
    expect(apiErrorKey('education.terms.in_use')).toBe('education.errors.terms.in_use');
    expect(apiErrorKey('catalog.skill_categories.in_use')).toBe(
      'catalog.errors.skill_categories.in_use',
    );
  });
});

describe('inlineApiErrorKey', () => {
  it('returns null for errors the interceptor already reports', () => {
    expect(inlineApiErrorKey({ status: 0, code: 'common.unavailable' })).toBeNull();
    expect(inlineApiErrorKey({ status: 503, code: 'common.unavailable' })).toBeNull();
    expect(inlineApiErrorKey({ status: 403, code: 'common.forbidden' })).toBeNull();
    expect(inlineApiErrorKey({ status: 412, code: 'common.concurrency_conflict' })).toBeNull();
  });

  it('translates business errors', () => {
    expect(inlineApiErrorKey({ status: 409, code: 'education.terms.overlap' })).toBe(
      'education.errors.terms.overlap',
    );
  });
});

describe('definitionRoutes', () => {
  const config: DefinitionScreenConfig = {
    type: 'catalog.skill',
    i18n: 'catalog.skills',
    icon: 'checklist',
    permissions: { view: 'catalog.view', manage: 'catalog.development.manage' },
    fields: [],
  };

  it('declares list, new, edit and details with the config as route data', () => {
    const [root] = definitionRoutes(config);
    expect(root.canMatch).toHaveLength(1);
    const routes = root.children!;
    expect(routes.map((r) => r.path)).toEqual(['', 'new', ':id/edit', ':id']);
    expect(routes[1].canMatch).toHaveLength(1);
    for (const r of routes) {
      expect(r.data?.['config']).toBe(config);
      expect(r.loadComponent).toBeTypeOf('function');
    }
  });

  it('asks before leaving a form, and a page of its own that may hold edits', () => {
    const guarded = (pages?: DefinitionScreenConfig['pages']) =>
      definitionRoutes({ ...config, pages })[0]
        .children!.filter((r) => r.canDeactivate?.includes(unsavedChangesGuard))
        .map((r) => r.path);
    const page = () => Promise.reject(new Error('not loaded'));
    expect(guarded()).toEqual(['new', ':id/edit']);
    expect(guarded({ list: page, details: page })).toEqual(['', 'new', ':id/edit', ':id']);
  });
});
