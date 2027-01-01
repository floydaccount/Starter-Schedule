// A downloaded month has to come back the same when it is uploaded. The script's own reader (apps-script/) reads the file here.
// The script calls a shift early when it starts at 7, so the early ones here do.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { loadBackend } = createRequire(import.meta.url)('../apps-script/dev/local.js');
const shifts = [[1, 'Links', 'Early', 'Ann A', '7-3'], [1, 'Links', 'Late', 'Ben B', '9-6'], [1, 'Harbor', 'Early', 'Dee & Co', '7-2:30'], [2, 'Harbor', 'Late', 'Ben B', '9-6'], [31, 'Links', 'Early', 'Ben B', '7-12']];
const store = {
  'year|2027': shifts.map(([d, course, slot, name, shift]) => ({ month: 'March', date: 'Mar ' + d, course, slot, name, shift })),
  'notes|2027': [{ month: 'March', day: 1, course: 'Links', note: 'Member "Classic" <9:00>' }, { month: 'March', day: 2, course: 'Links', note: 'Shotgun' }, { month: 'March', day: 2, course: 'Harbor', note: 'Shotgun' }, { month: 'March', day: 3, course: 'Links', note: 'Harbor guests here' }, { month: 'March', day: 31, course: 'Harbor', note: 'Aerify' }],
  'requests|2027': { March: { 'Ann A': [5, 6] } }
};
globalThis.location = { search: '', hostname: 'localhost' };
globalThis.localStorage = { getItem: k => { const v = store[k.split('|').slice(2).join('|')]; return v ? JSON.stringify({ at: 1, value: v }) : null; }, setItem() {} };
const { monthFile, hoursFile } = await import('../js/downloads.js');
const backend = loadBackend(), read = file => backend.readWorkbook(Buffer.from(file.bytes).toString('base64'));
const roster = [['Ann A', ''], ['Ben B', ''], ['Dee & Co', '']];

test('a downloaded month can be uploaded again', () => {
  const file = monthFile('2027', 'March', false, false, true), found = backend.findMonthTabs(read(file));
  assert.equal(file.name, 'Starter Schedule March 2027.xlsx');
  assert.deepEqual(Array.from(found.tabs, t => t.month + ' ' + t.year), ['March 2027']); // Hours and Days off aren't taken for a month
  const month = JSON.parse(JSON.stringify(backend.readMonthTab(found.tabs[0], backend.useAnswers({ rows: roster, table: { rows: roster, width: 2 } }, {}).find)));
  assert.deepEqual([month.problems, month.unknownNames], [[], []]);
  assert.deepEqual(month.days.flatMap(d => ['Links', 'Harbor'].flatMap(c => d[c].map(e => [d.day, c, e.slot, e.name, e.shift]))), shifts);
  assert.deepEqual(month.days.flatMap(d => d.notes.map(n => [d.day, n.note, n.courses.join()])), [[1, 'Member "Classic" <9:00>', 'Links'], [2, 'Shotgun', 'Links,Harbor'], [3, 'Harbor guests here', 'Links'], [31, 'Aerify', 'Harbor']]);
});

test('a file for Excel is a workbook the script can open', () => assert.ok(read(hoursFile('2027'))));
