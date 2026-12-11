import { ratingComplete } from './evaluation-setup';
import { CategoryItem, DiagnosisInput, MetricItem } from '../data-access/models';
import { categoryTree } from './categories';
import { checkDiagnosis, rangeValid } from './diagnosis-editor';
import { checkMetrics, groupByHeading, metricInputs, rowOf } from './metrics-editor';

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
          {
            code: 'S',
            nameAr: '',
            nameEn: 'S',
            minValue: 1,
            maxValue: 3,
            levels: [],
            required: false,
            isActive: true,
          },
        ],
      }),
    ).toBe('diagnosis.editor.scalesMissing');
    const scale = (minValue: number, maxValue: number, bands: [number, number][]) => ({
      code: 'S',
      nameAr: 'ش',
      nameEn: 'S',
      minValue,
      maxValue,
      levels: bands.map(([from, to], i) => ({ code: `B${i}`, nameAr: 'ب', nameEn: 'B', from, to })),
      required: false,
      isActive: true,
    });
    expect(
      checkDiagnosis({
        ...blank(),
        scales: [
          scale(1, 3, [
            [1, 1],
            [2, 3],
          ]),
        ],
      }),
    ).toBeNull();
    expect(rangeValid(scale(3, 3, []))).toBe(false);
    expect(rangeValid(scale(1, 3, [[2, 4]]))).toBe(false);
    expect(
      rangeValid(
        scale(1, 5, [
          [1, 3],
          [3, 5],
        ]),
      ),
    ).toBe(false);
    expect(checkDiagnosis({ ...blank(), scales: [scale(1, 3, [[0, 1]])] })).toBe(
      'diagnosis.editor.rangeInvalid',
    );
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
    domainId: 'dom',
    domainCode: 'COG',
    unit: null,
    disciplineId: 'psy',
    disciplineCode: 'PSY',
    disciplineNameAr: 'نفسي',
    disciplineNameEn: 'Psychology',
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
      disciplineId: 'psy',
      subjectId: null,
      respondent: 'Both',
      required: true,
      unit: null,
      threshold: null,
      higherIsBetter: true,
    });
  });

  it('sends a quantity with its unit and target, and refuses one without a target', () => {
    const row = { ...rowOf(metric('m1', 'h1')), unit: ' words/min ', threshold: 60 };
    expect(metricInputs([row])[0]).toEqual(
      expect.objectContaining({ unit: 'words/min', threshold: 60 }),
    );
    expect(checkMetrics([row])).toBeNull();
    expect(checkMetrics([{ ...row, threshold: null }])).toBe('diagnosis.metrics.quantityMissing');
    expect(metricInputs([{ ...row, unit: null }])[0]).toEqual(
      expect.objectContaining({ unit: null, threshold: null }),
    );
  });

  it('accepts the rating only when every number 0–10 has both meanings', () => {
    const full = Array.from({ length: 11 }, (_, value) => ({
      value,
      meaningAr: 'م' + value,
      meaningEn: 'm' + value,
    }));
    expect(ratingComplete(full)).toBe(true);
    expect(ratingComplete(full.slice(1))).toBe(false);
    expect(ratingComplete(full.map((l) => (l.value === 5 ? { ...l, meaningEn: ' ' } : l)))).toBe(
      false,
    );
  });
});
