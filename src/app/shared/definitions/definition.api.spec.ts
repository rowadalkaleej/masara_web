import { auditEntityOf } from './definition.api';

describe('auditEntityOf', () => {
  it('names the dedicated Education tables by their own entity', () => {
    expect(auditEntityOf('education.stage')).toBe('Stage');
    expect(auditEntityOf('education.grade')).toBe('Grade');
    expect(auditEntityOf('education.subject')).toBe('Subject');
    expect(auditEntityOf('education.program')).toBe('Program');
  });

  it('keeps the generic row entity for Catalog definitions', () => {
    expect(auditEntityOf('catalog.skill')).toBe('ReferenceDefinition');
  });
});
