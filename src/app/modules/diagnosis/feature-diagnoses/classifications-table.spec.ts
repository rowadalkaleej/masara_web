import { ApiError } from '@core';
import { usageOf } from '../ui/in-use-dialog';
import { blankClassification, classificationProblem, moveRow } from './classifications-table';

const row = (standardCode: string, extra = {}) => ({
  ...blankClassification(),
  standardCode,
  officialName: `Name ${standardCode}`,
  ...extra,
});

describe('classification rows', () => {
  it('accepts complete rows', () => {
    expect(classificationProblem([row('F84.0'), row('299.00', { system: 'DSM5TR' })])).toBeNull();
  });

  it('names the first problem like the API would', () => {
    expect(classificationProblem([row('')])).toBe('diagnosis.classifications.missing');
    expect(classificationProblem([row('X1', { system: 'Other' })])).toBe(
      'diagnosis.classifications.otherMissing',
    );
    expect(classificationProblem([row('F84.0', { referenceUrl: 'http://x.org' })])).toBe(
      'diagnosis.classifications.urlInvalid',
    );
    expect(classificationProblem([row('F84.0'), row('f84.0 ')])).toBe(
      'diagnosis.classifications.duplicate',
    );
  });

  it('moves a row and keeps the others', () => {
    expect(moveRow(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(moveRow(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
  });
});

describe('in-use answer', () => {
  it('reads the usage counts of a 409', () => {
    const error: ApiError = {
      status: 409,
      code: 'diagnosis.categories.in_use',
      title: 'Conflict',
      args: {
        usage: [
          { kind: 'diagnosis.subcategories', count: 2 },
          { kind: 'diagnosis.diagnoses', count: 0 },
        ],
      },
    };
    expect(usageOf(error)).toEqual([{ kind: 'diagnosis.subcategories', count: 2 }]);
    expect(usageOf({ ...error, args: undefined })).toEqual([]);
  });
});
