import { idBatches } from './id-batches';

describe('idBatches', () => {
  it('asks for 100 ids at most at once, and for nothing without any', () => {
    const ids = Array.from({ length: 201 }, (_, i) => `id${i}`);
    const batches = idBatches(ids);
    expect(batches.map((b) => b.length)).toEqual([100, 100, 1]);
    expect(batches.flat()).toEqual(ids);
    expect(idBatches([])).toEqual([]);
  });
});
