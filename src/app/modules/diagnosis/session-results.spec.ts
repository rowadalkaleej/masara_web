import { LinkedSessionResults, SectionDetails } from './data-access/section-models';
import { openSectionPage as open, putSection as put } from './testing/open-section';
import { quantityItem, ratingItem, readOnly, section, yesNoItem } from './testing/sections';

const TITLE = 'diagnosis.sections.items.sessionResults';
const looks: LinkedSessionResults = {
  performanceAr: 'ينظر إلى من يناديه',
  performanceEn: null,
  measurementType: 'Rating',
  unit: null,
  results: [
    { date: '2026-05-10', value: 4 },
    { date: '2026-05-17', value: 6 },
    { date: '2026-05-24', value: 5 },
  ],
};
const percent: LinkedSessionResults = {
  ...looks,
  measurementType: 'PercentCorrect',
  results: [{ date: '2026-05-24', value: 83.33 }],
};
const counted: LinkedSessionResults = {
  ...looks,
  measurementType: 'Quantity',
  unit: { ar: 'كلمات', en: 'words' },
  results: [{ date: '2026-05-24', value: 3 }],
};
/** A section of a re-diagnosis. The last item has no linked objective. */
const again: SectionDetails = {
  ...section,
  items: [
    { ...ratingItem, rating: null, sessionResults: looks },
    { ...quantityItem, value: null, sessionResults: percent },
    { ...yesNoItem, sessionResults: counted },
    { ...yesNoItem, id: 'i4', nameAr: 'يلوّح' },
  ],
};
/** The title, and each result. */
const linesOf = (item: Element) => {
  const place = item.querySelector('.session-results');
  if (!place) return null;
  const lines = [...place.querySelectorAll('li')].map((li) => li.textContent!);
  const title = place.textContent!.split(lines[0])[0];
  return [title, ...lines].map((line) => line.replace(/\s+/g, ' ').trim());
};

describe('the session results at a skill item of a re-diagnosis', () => {
  it('stand there with the objective and the days, in its measure, for information', async () => {
    const { items } = await open(again);
    const title = `${TITLE}: ينظر إلى من يناديه`;
    // By skill area: the quantity comes last on the page.
    expect(items().map(linesOf)).toEqual([
      [title, '10/05/2026: 4 / 10', '17/05/2026: 6 / 10', '24/05/2026: 5 / 10'],
      [title, '24/05/2026: 3 كلمات'],
      null,
      [title, '24/05/2026: 83%'],
    ]);
  });

  it('fill nothing in, are not sent, and are read out with the field', async () => {
    const { el, http, items, save } = await open(again);
    const [rating] = items();
    expect(rating.querySelectorAll('.session-results input, .session-results button')).toHaveLength(
      0,
    );
    expect(rating.querySelectorAll('input:checked')).toHaveLength(0);
    const described = rating.querySelector('[role=radiogroup]')!.getAttribute('aria-describedby')!;
    expect(
      described.split(' ').some((id) => el.querySelector(`#${id}`)?.matches('.session-results')),
    ).toBe(true);
    await save();
    const { body } = http.expectOne(put).request;
    expect(body.answers[0]).toMatchObject({ rating: null, value: null, answer: null });
    expect(JSON.stringify(body)).not.toContain('sessionResults');
  });

  it('are there for who only reads the section too', async () => {
    const reader = await open({ ...again, ...readOnly });
    expect(reader.el.querySelectorAll('.session-results')).toHaveLength(3);
  });

  it('are nowhere in a first diagnosis', async () => {
    const { el } = await open(section);
    expect(el.querySelector('.session-results')).toBeNull();
  });
});
