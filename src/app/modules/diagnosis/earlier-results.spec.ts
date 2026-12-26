import { EarlierResult, SectionDetails, SectionItem } from './data-access/section-models';
import { openSectionPage as open, putSection as put } from './testing/open-section';
import { quantityItem, ratingItem, readOnly, section, yesNoItem } from './testing/sections';

const T = 'diagnosis.sections.items';
/** The earlier result of an item that was measured then as it is now. */
const earlier = (
  { type, unit, target, direction }: SectionItem,
  result: Partial<EarlierResult>,
): EarlierResult => ({
  type,
  unit,
  target,
  direction,
  rating: null,
  value: null,
  answer: null,
  isWeakPoint: false,
  date: '2026-03-12',
  ...result,
});
/** A section of a re-diagnosis: two items have a new answer, and one was not in the first diagnosis. */
const again: SectionDetails = {
  ...section,
  earlierRatingMeanings: section.ratingMeanings,
  items: [
    { ...ratingItem, rating: 8, earlier: earlier(ratingItem, { rating: 4, isWeakPoint: true }) },
    { ...yesNoItem, earlier: earlier(yesNoItem, { answer: 'Yes' }) },
    { ...yesNoItem, id: 'i4', nameAr: 'يلوّح' },
    {
      ...quantityItem,
      value: 16,
      earlier: earlier(quantityItem, { value: 9.5, isWeakPoint: true }),
    },
  ],
};
const text = (e: Element | null) => e?.textContent!.replace(/\s+/g, ' ').trim() ?? null;

describe('the earlier results in a re-diagnosis', () => {
  it('stand in words beside the new ones, with their date', async () => {
    const { items } = await open({ ...again, ...readOnly });
    const [rating, yesNo, added, quantity] = items();
    expect(text(rating.querySelector('.earlier'))).toBe(
      `${T}.earlier (12/03/2026): 4 · مساعدة جزئية · ${T}.earlierWeakPoint`,
    );
    expect(text(rating.querySelector('.answer'))).toBe(`${T}.now: 8 · مع التذكير`);
    expect(text(quantity.querySelector('.earlier'))).toBe(
      `${T}.earlier (12/03/2026): 9.5 دقائق · ${T}.earlierWeakPoint`,
    );
    expect(text(quantity.querySelector('.answer'))).toBe(`${T}.now: 16 دقائق`);
    expect(text(yesNo.querySelector('.earlier'))).toBe(
      `${T}.earlier (12/03/2026): ${T}.answers.Yes`,
    );
    expect(text(yesNo.querySelector('.answer'))).toBe(`${T}.now: ${T}.noAnswer`);
    expect(added.querySelector('.earlier')).toBeNull();
    expect(text(added.querySelector('.answer'))).toBe(`${T}.noAnswer`);
  });

  it('keep the wording that the rating scale had then', async () => {
    const { items } = await open({
      ...again,
      ...readOnly,
      earlierRatingMeanings: [{ from: 1, to: 5, nameAr: 'بمساعدة', nameEn: 'With help' }],
    });
    expect(text(items()[0].querySelector('.earlier'))).toBe(
      `${T}.earlier (12/03/2026): 4 · بمساعدة · ${T}.earlierWeakPoint`,
    );
    expect(text(items()[0].querySelector('.answer'))).toBe(`${T}.now: 8 · مع التذكير`);
  });

  /** `quantityItem` asks for 15 minutes or more. */
  it.each<[string, Partial<EarlierResult>, string]>([
    ['another target', { value: 9.5, target: 20 }, `9.5 ${T}.of 20 دقائق`],
    [
      'another unit',
      { value: 19, target: 20, unit: { ar: 'كلمة', en: 'words' } },
      `19 ${T}.of 20 كلمة`,
    ],
    [
      'a unit that was written in English only',
      { value: 19, target: 20, unit: { ar: null, en: 'words' } },
      `19 ${T}.of 20 words`,
    ],
    [
      'another direction',
      { value: 9.5, direction: 'LowerIsBetter' },
      `9.5 ${T}.of 15 دقائق · ${T}.directions.LowerIsBetter`,
    ],
    [
      'a rating',
      { type: 'Rating', rating: 4, unit: null, target: null, direction: null },
      `4 ${T}.of 10 · مساعدة جزئية`,
    ],
    [
      'yes or no',
      { type: 'YesNo', answer: 'No', unit: null, target: null, direction: null },
      `${T}.answers.No`,
    ],
    ['another target, without an answer', { target: 20 }, `${T}.noAnswer`],
  ])('say what they were measured against when that was %s', async (_, then, shown) => {
    const item = { ...quantityItem, value: 16, earlier: earlier(quantityItem, then) };
    const { items } = await open({ ...again, items: [item] });
    expect(text(items()[0].querySelector('.earlier'))).toBe(`${T}.earlier (12/03/2026): ${shown}`);
  });

  it('are read out with the field of the new one', async () => {
    const { el, items } = await open(again);
    const described = items().map((item) => {
      const field = item.querySelector('[role=radiogroup], input[type=number]')!;
      return (field.getAttribute('aria-describedby') ?? '')
        .split(' ')
        .some((id) => id && el.querySelector(`#${id}`)?.matches('.earlier'));
    });
    expect(described).toEqual([true, true, false, true]);
  });

  it('are read only, do not fill the new one in, and are not sent', async () => {
    const { http, items, save } = await open(again);
    expect(items()[1].querySelectorAll('.earlier input, .earlier button')).toHaveLength(0);
    const answers = items()[1].querySelectorAll<HTMLInputElement>('input[type=radio]');
    expect([...answers].map((a) => a.checked)).toEqual([false, false, false]);
    answers[1].click();
    await save();
    const request = http.expectOne(put);
    expect(request.request.body.answers[1]).toEqual({
      itemId: 'i3',
      rating: null,
      value: null,
      answer: 'No',
      note: null,
      isNoteInternal: false,
    });
  });

  it('are nowhere in a first diagnosis', async () => {
    const { el } = await open({ ...section, ...readOnly });
    expect(el.textContent).not.toContain(`${T}.earlier`);
    expect(el.textContent).not.toContain(`${T}.now`);
  });
});
