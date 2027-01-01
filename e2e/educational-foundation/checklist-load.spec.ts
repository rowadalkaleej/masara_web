import { APIRequestContext, Page } from '@playwright/test';
import { crc32 } from 'node:zlib';
import { asHeadSupervisor, code, expect, run, test, searchIn } from '../support';

const HEADERS = [
  'القسم (عربي) / Section (Arabic)',
  'القسم (إنجليزي) / Section (English)',
  'الفئة العمرية بالأشهر / Age range (months)',
  'البند (عربي) / Item (Arabic)',
  'البند (إنجليزي) / Item (English)',
  'محور المهارات / Skill area',
  'الهدف العام (عربي) / Goal (Arabic)',
  'الهدف العام (إنجليزي) / Goal (English)',
  'الاستراتيجية / Strategy',
  'النشاط المنزلي (عربي) / Home activity (Arabic)',
  'النشاط المنزلي (إنجليزي) / Home activity (English)',
];

/** A zip whose parts are stored as they are: all that an .xlsx file needs to be. */
function zip(parts: Record<string, string>): Buffer {
  const files: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const [path, text] of Object.entries(parts)) {
    const name = Buffer.from(path);
    const data = Buffer.from(text);
    // Version, flags, method (stored), time, date, checksum, both sizes, length of the name, no extra field.
    const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0);
    common.writeUInt16LE(0x21, 8);
    common.writeUInt32LE(crc32(data), 10);
    common.writeUInt32LE(data.length, 14);
    common.writeUInt32LE(data.length, 18);
    common.writeUInt16LE(name.length, 22);
    const file = Buffer.concat([Buffer.from('PK\x03\x04'), common, name, data]);
    // No comment, first disk, no attributes, then where the file starts.
    const rest = Buffer.alloc(14);
    rest.writeUInt32LE(offset, 10);
    directory.push(Buffer.from('PK\x01\x02'), Buffer.from([20, 0]), common, rest, name);
    files.push(file);
    offset += file.length;
  }
  const index = Buffer.concat(directory);
  const end = Buffer.alloc(18);
  end.writeUInt16LE(files.length, 4);
  end.writeUInt16LE(files.length, 6);
  end.writeUInt32LE(index.length, 8);
  end.writeUInt32LE(offset, 12);
  return Buffer.concat([...files, index, Buffer.from('PK\x05\x06'), end]);
}

/** The template filled in with these rows. */
function workbook(rows: string[][]): Buffer {
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const cell = (text: string) => `<c t="inlineStr"><is><t>${text}</t></is></c>`;
  const sheet = [HEADERS, ...rows].map((row) => `<row>${row.map(cell).join('')}</row>`).join('');
  return zip({
    'xl/workbook.xml': `<workbook xmlns="${main}" xmlns:r="${office}"><sheets><sheet name="Checklist" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${office}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    'xl/worksheets/sheet1.xml': `<worksheet xmlns="${main}"><sheetData>${sheet}</sheetData></worksheet>`,
  });
}

const choose = (page: Page, rows: string[][]) =>
  page.locator('input[type="file"]').setInputFiles({
    name: 'checklist.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: workbook(rows),
  });

/** Signs in as a new Head Supervisor, with a discipline and a skill area of a domain that needs no subject. */
async function prepare(page: Page, request: APIRequestContext) {
  const api = await asHeadSupervisor(page, request, 'load');
  const make = async (segment: string, entry: string, rest: object = {}) => {
    const body = { code: entry, nameAr: `ع ${entry}`, nameEn: `N ${entry}`, ...rest };
    await api.post(`/api/v1/catalog/${segment}`, body);
    return entry;
  };
  const domains = await api.get<{ id: string; code: string }[]>('/api/v1/catalog/domains/lookup');
  const parentId = domains.find((d) => d.code !== 'ACD')!.id;
  const discipline = await make('disciplines', code('LDD'));
  const area = await make('skill-areas', code('LDA'), { parentId });
  return { discipline, area };
}

test('a checklist is loaded from a file, and again as a new version', async ({ page, request }) => {
  const { discipline, area } = await prepare(page, request);
  const listening = ['الاستماع', 'Listening'];
  const speaking = ['التحدث', 'Speaking'];
  const row = (section: string[], item: string, skillArea = area) => [
    ...[...section, '12-24', `ع ${item} ${run}`, `${item} ${run}`],
    ...[skillArea, `هدف ${item} ${run}`, `Goal ${item} ${run}`],
  ];

  await page.goto('/catalog/checklists');
  await page.getByRole('link', { name: 'Load from Excel' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download the empty template' }).click();
  expect((await download).suggestedFilename()).toBe('checklist-template.xlsx');

  const entry = code('LDC');
  await page.locator('#code').fill(entry);
  await page.locator('#nameAr').fill(`ع ${entry}`);
  await page.locator('#nameEn').fill(`N ${entry}`);
  await page.locator('#attr-masteryRule-percent').fill('80');
  await page.locator('#attr-masteryRule').fill('3');
  await searchIn(page.locator('#attr-discipline'), discipline);
  await page.getByRole('option', { name: discipline }).click();

  // A row with an unknown skill area stops the load, and its error leads to it.
  await choose(page, [row(listening, 'Points'), row(speaking, 'Waves', 'NO-SUCH-AREA')]);
  const confirm = page.getByRole('button', { name: 'Confirm the load' });
  await expect(page.getByText('The catalog has no skill area with this name or code.')).toHaveCount(
    2,
  );
  await expect(confirm).toBeDisabled();
  await page.getByRole('button', { name: 'Row 3' }).click();
  await expect(page.locator('tr[data-row="3"]')).toBeFocused();

  await choose(page, [row(listening, 'Points'), row(speaking, 'Waves')]);
  await confirm.click();
  await expect(page.getByRole('heading', { name: `N ${entry}` })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Items (2)' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  // The sections of the file, each with its number of items.
  const sections = page.locator('app-checklist-sections th.section');
  await expect(sections).toHaveText(['Listening (1)', 'Speaking (1)']);

  await page.getByRole('link', { name: 'Load a new version from Excel' }).click();
  await expect(page.getByText('Loading a file creates version 2.')).toBeVisible();
  await choose(page, [row(listening, 'Points'), row(speaking, 'Waves'), row(speaking, 'Names')]);
  await confirm.click();
  await expect(page.getByRole('tab', { name: 'Items (3)' })).toBeVisible();
  await expect(sections).toHaveText(['Listening (1)', 'Speaking (2)']);
  await page.getByRole('tab', { name: 'Versions (2)' }).click();
  await expect(page.getByRole('link', { name: 'Version 1' })).toBeVisible();
});
