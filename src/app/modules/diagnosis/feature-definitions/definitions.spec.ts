import { CategoryItem, DiagnosisInput, MetricItem } from '../data-access/models';
import { categoryTree } from './categories';
import { checkDiagnosis } from './diagnosis-editor';
import { groupByHeading, metricInputs, rowOf } from './metrics-editor';

const cat = (id: string, parentId: string | null, sequence: number): CategoryItem => ({
  id,
  code: id,
  nameAr: id,
  nameEn: id,
  descriptionAr: null,
  descriptionEn: null,
  parentId,
  sequence,
  isActive: true,
  reviewedAt: null,
  diagnosisCount: 0,
  version: 1,
});

const blank = (): DiagnosisInput => ({
  code: 'ASD',
  nameAr: 'توحد',
  nameEn: 'Autism',
  categoryId: 'c1',
  isFormal: true,
  isComposite: false,
  codes: [],
  subtypes: [],
  scales: [],
  fields: [],
});

describe('diagnosis catalogue helpers', () => {
  it('orders categories as a tree: each parent then its children, by sequence', () => {
    const rows = categoryTree([
      cat('b', null, 2),
      cat('a1', 'a', 1),
      cat('a', null, 1),
      cat('a0', 'a', 0),
    ]);
    expect(rows.map((r) => `${r.depth}:${r.item.id}`)).toEqual(['0:a', '1:a0', '1:a1', '0:b']);
    expect(rows[0].first && !rows[0].last).toBe(true);
    expect(rows[3].last).toBe(true);
  });

  it('checks a diagnosis before saving', () => {
    expect(checkDiagnosis(blank())).toBeNull();
    expect(checkDiagnosis({ ...blank(), categoryId: '' })).toBe('diagnosis.editor.generalMissing');
    expect(checkDiagnosis({ ...blank(), codes: [{ system: 'Other', code: 'X1' }] })).toBe(
      'diagnosis.editor.codesMissing',
    );
    expect(
      checkDiagnosis({
        ...blank(),
        scales: [
          { code: 'S', nameAr: 'ش', nameEn: 'S', levels: [], required: false, isActive: true },
        ],
      }),
    ).toBe('diagnosis.editor.scalesMissing');
    expect(
      checkDiagnosis({
        ...blank(),
        fields: [
          {
            code: 'F',
            nameAr: 'ح',
            nameEn: 'F',
            kind: 'Choice',
            required: false,
            isActive: true,
            options: [],
          },
        ],
      }),
    ).toBe('diagnosis.editor.fieldsMissing');
  });

  const metric = (skillId: string, headingId: string): MetricItem => ({
    id: skillId,
    diagnosisId: 'd1',
    skillId,
    skillCode: skillId,
    nameAr: skillId,
    nameEn: skillId,
    headingId,
    headingNameAr: headingId,
    headingNameEn: headingId,
    domainId: null,
    domainCode: null,
    scaleId: 's',
    scaleCode: 'WMG-3',
    scaleNameAr: null,
    scaleNameEn: null,
    discipline: 'Psychology',
    subjectId: null,
    respondent: 'Both',
    required: true,
    threshold: null,
    higherIsBetter: true,
    sequence: 0,
    skillActive: true,
  });

  it('groups metrics by heading in first-seen order and sends only the wire fields', () => {
    const rows = [metric('m1', 'h1'), metric('m2', 'h2'), metric('m3', 'h1')].map(rowOf);
    const groups = groupByHeading(rows);
    expect(groups.map((g) => g.key)).toEqual(['h1', 'h2']);
    expect(groups[0].rows.map((r) => r.index)).toEqual([0, 2]);
    const wire = metricInputs(rows);
    expect(wire[0]).toEqual({
      skillId: 'm1',
      newMetric: null,
      scaleId: 's',
      discipline: 'Psychology',
      subjectId: null,
      respondent: 'Both',
      required: true,
      threshold: null,
      higherIsBetter: true,
    });
  });
});
