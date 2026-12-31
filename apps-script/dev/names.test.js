// Clean Up Names: suggestions, checks and what a change does to the rows. Run in Node; no Google service is involved.
//   node --test apps-script/dev/names.test.js
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const {loadBackend, fixturesFolder} = require('./local');

const backend = loadBackend();
const plain = value => JSON.parse(JSON.stringify(value)); // objects from the backend come from another realm
const DAY = 864e5;

// The data readNameData gives, from short rows: shifts [day, month, year, course, slot, name, shift], requests [name, month, day, year]
function sheet({shifts = [], requests = [], starters = []}) {
  const table = (header, rows) => ({header: [...header], width: header.length, rows});
  const rows = starters.map(r => [r[0], r[1] || '', r[2] || '']);
  return {
    schedule: table(backend.SCHEDULE_HEADER, shifts.map(([day, month, year, course, slot, name, shift = '7-3']) => [day, month, course, slot, name, shift && 'S:' + shift, year])),
    requests: table(backend.REQUESTS_HEADER, requests.map(([name, month, day, year]) => [name, month, day, 'sent', year])),
    roster: {rows, table: table(backend.STARTERS_HEADER, rows)}
  };
}
const worked = (name, ...days) => days.map(day => [day, 'March', 2027, 'Links', 'Early', name]);
const suggest = parts => { const data = sheet(parts); return plain(backend.likelySame(backend.collectNames(data), data.roster.rows)); };
const plan = (parts, merges, different) => plain(backend.planNames(sheet(parts), {merges: merges.map(([from, to]) => ({from, to})), different}));
const starters = (rows, merges, different = []) => plain(backend.changeStarters(rows.map(r => [r[0], r[1] || '', r[2] || '']), merges.map(([from, to]) => ({from, to})), different));

test('which names are likely the same', () => {
  const names = (...list) => suggest({shifts: list.flatMap((name, i) => worked(name, i + 1))}).map(s => s.names.slice().sort().join('+'));
  const same = [['Ann A', 'ann a'], ['Ann A', 'Ann  A.'], ['Ann-Marie', 'Ann Marie'], ['Ann', 'Ann A'], ['Marta K', 'Mara K'], ['Marta K', 'Martta K'], ['Marta K', 'Marla K'], ['Marta K', 'Matra K'], ['Marta', 'Marla']];
  const different = [['Dana F', 'Dana J'], ['Dana F', 'Dana S'], ['Ann A', 'Ben B'], ['Marta K', 'Matra L'], ['Coach Kim', 'Kim'], ['Marta K', 'Mrat K']];
  same.forEach(pair => assert.equal(names(...pair).length, 1, pair.join(' and ')));
  different.forEach(pair => assert.equal(names(...pair).length, 0, pair.join(' and ')));
});

test('which name a suggestion keeps, and why', () => {
  const both = {shifts: [...worked('Ann', 1, 2, 3), ...worked('Ann A', 4)]};
  assert.deepEqual(suggest({...both, starters: [['Ann A', 'Ann']]}), [{names: ['Ann', 'Ann A'], keep: 'Ann A', why: ['The Excel upload already reads Ann as Ann A.', 'They never worked on the same day.']}]);
  assert.deepEqual(suggest(both), [{names: ['Ann A', 'Ann'], keep: 'Ann', why: ['Ann is just the first name of Ann A.', 'They never worked on the same day.']}]);
  assert.equal(suggest({...both, starters: [['Ann'], ['Ann A']]})[0].keep, 'Ann');
  assert.deepEqual(suggest({shifts: worked('Ann', 1), starters: [['Ann A']]})[0].why, ['Ann is just the first name of Ann A.'], 'nothing to compare for someone with no shifts');
  assert.deepEqual(suggest({shifts: [...worked('Ann', 1), ...worked('Ann A', 1)]}), [], 'worked on the same day');
  assert.deepEqual(suggest({...both, starters: [['Ann A', '', 'ann.']]}), [], 'marked as different people');
  assert.deepEqual(suggest({...both, starters: [['Ann', '', 'Zed Z, Ann A']]}), []);
});

test('a first name that fits several people is one suggestion', () => {
  const shifts = [...worked('Ann', 1), ...worked('Ann A', 2), ...worked('Ann B', 3), ...worked('Ann C', 1)];
  assert.deepEqual(suggest({shifts}), [{names: ['Ann', 'Ann A', 'Ann B'], keep: null, why: ['Ann could be any of these people.', 'Ann never worked on the same day as any of them.']}]);
  assert.equal(suggest({shifts, starters: [['Ann', '', 'Ann A']]})[0].keep, 'Ann');
});

test('things to check', () => {
  const data = sheet({
    shifts: [
      [2, 'March', 2027, 'Links', 'Early', 'Ann A'], [2, 'March', 2027, 'Harbor', 'Early', 'Ann A'],
      [3, 'March', 2027, 'Links', 'Early', 'Ann A'], [3, 'March', 2027, 'Links', 'Early', 'Ben B'],
      [4, 'March', 2027, 'Links', 'Early', 'Ann A', ''], [5, 'March', 2027, 'Links', 'Late', 'Ann A', '9-float'],
      [1, 'March', 2027, 'Links', 'Early', 'Cal C'], [1, 'March', 2027, 'Links', 'Early', 'Cal C'], [1, 'March', 2027, 'Links', 'Early', 'Cal C'],
      [6, 'March', 2027, 'Links', 'Early', 'Cal C', '9-4'], [6, 'March', 2027, 'Links', 'Late', 'Cal C', '10-6'],
      [31, 'February', 2027, 'Links', 'Early', 'Cal C'], [7, 'March', 'soon', 'Links', 'Early', 'Cal C'], [8, 'March', '', 'Links', 'Early', 'Cal C', '8:30-5']
    ],
    requests: [['Ann A', 'July', 4, 2027], ['Ann A', 'July', 5, ''], ['Ben B', 'July', 6, 'x'], ['Ben B', 'July', 40, 2027]]
  });
  assert.deepEqual(plain(backend.scheduleChecks(data)), [
    [1, 'Mar 1, 2027, Links: the same row for Cal C is there more than once.'],
    [2, 'Mar 2, 2027: Ann A is on both courses.'],
    [3, 'Mar 3, 2027, Links: Ann A and Ben B are in the same Early spot.'],
    [4, 'Mar 4, 2027, Links: Ann A has no shift time.'],
    [5, 'Mar 5, 2027, Links: Ann A has the shift "9-float", which isn\'t a time.'],
    [6, 'Mar 6, 2027: Cal C is on Links more than once.']
  ].map(([day, message]) => ({month: 'March', year: 2027, day, message})).concat([
    {month: 'February', year: null, day: null, message: 'A shift for Cal C has a date that can\'t be read: day "31", month "February", year "2027".'},
    {month: 'March', year: null, day: null, message: 'A shift for Cal C has a date that can\'t be read: day "7", month "March", year "soon".'},
    {month: 'July', year: null, day: null, message: 'A day-off request from Ben B has a date that can\'t be read: day "6", month "July", year "x".'},
    {month: 'July', year: null, day: null, message: 'A day-off request from Ben B has a date that can\'t be read: day "40", month "July", year "2027".'}
  ]));
});

test('years, including ones Sheets turned into dates', () => {
  const asDate = days => new Date(new Date(1899, 11, 30).getTime() + days * DAY);
  const cases = [[2026, 2026], ['2026', 2026], ['', null], [null, null], ['soon', null], [asDate(2026), 2026], [asDate(2027), 2027], [new Date(2026, 6, 4), 2026], [new Date(1950, 0, 1), null]];
  cases.forEach(([cell, year]) => assert.equal(backend.typedYear(cell), year, String(cell)));
  assert.equal(backend.rowYear(''), 2026);
});

test('what stops a change', () => {
  const parts = {shifts: [...worked('Ann', 1), ...worked('Ann A', 2), ...worked('Ben B', 3)]};
  const problems = (merges, different) => plan(parts, merges, different).problems;
  assert.deepEqual(problems([['Ann', 'Ann A']]), []);
  assert.deepEqual(problems([['Ann', 'New Name'], ['Ben B', 'New Name']]), []);
  assert.deepEqual(problems([['Ann', ' ']]), ['A name is empty.']);
  assert.deepEqual(problems([['', 'Ann']]), ['A name is empty.']);
  assert.deepEqual(problems([['Ann', 'x'.repeat(41)]]), ['"' + 'x'.repeat(40) + '..." is too long. A name can have up to 40 letters.']);
  assert.deepEqual(problems([['Ann', 'x'.repeat(40)]]), []);
  for (const letter of '<>"|,') assert.equal(problems([['Ann', 'A' + letter]]).length, 1, letter);
  assert.deepEqual(problems([['Ann', 'Ann A'], ['Ann', 'Ben B']]), ['Ann is changed more than once.']);
  assert.deepEqual(problems([['Ann', 'Ann A'], ['Ann A', 'Ben B']]), ['Ann A is being changed too, so Ann can\'t become Ann A.']);
  assert.deepEqual(problems([['Nobody', 'Ann']]), ['There is no Nobody in the schedule.']);
  assert.deepEqual(problems([], [['Ann', 'Nobody']]), ['There is no Nobody in the schedule.']);
  assert.deepEqual(problems([], [['Ann']]), ['Two names are needed to say they are different people.']);
  assert.deepEqual(problems([['Ann', 'Ann A']], [['Ann', 'Ann A']]), ['Ann and Ann A can\'t be both the same person and different people.']);
  assert.equal(plan(parts, [['Ann', 'ben b.']]).merges[0].to, 'Ben B', 'a name typed carelessly is still that person');
  assert.equal(plan(parts, [['Ann', 'ANN']]).merges[0].to, 'ANN', 'only the capitals change');
});

test('what a change says before it is saved', () => {
  const parts = {shifts: [...worked('Ann', 1, 2, 3), [9, 'December', 2026, 'Links', 'Early', 'Ann'], ...worked('Ann A', 2, 3)], requests: [['Ann', 'July', 4, 2027]], starters: [['Ann A', '', 'Ann']]};
  const result = plan(parts, [['Ann', 'Ann A']]);
  assert.deepEqual(result.changes, [{from: 'Ann', to: 'Ann A', shifts: 4, requestDays: 1, months: ['December 2026', 'March 2027']}]);
  assert.deepEqual(result.warnings, ['Ann and Ann A both worked on Mar 2, 2027 and 1 other day, so they may be different people.', 'Ann and Ann A were marked as different people before.']);
  assert.equal(plan({shifts: [...worked('Ann', 1), ...worked('Anne', 1)]}, [['Ann', 'Ann A'], ['Anne', 'Ann A']]).warnings.length, 1, 'two old names who become one person');
});

test('the Starters tab after a change', () => {
  const list = [['Ann', 'Annie'], ['Ann A', 'Anna'], ['Ben B', 'Benny', 'Ann, Cal']];
  assert.deepEqual(starters(list, [['Ann', 'Ann A']]), [['Ann A', 'Anna, Ann, Annie', ''], ['Ben B', 'Benny', 'Ann A, Cal']]);
  assert.deepEqual(starters(list, [['Ann', 'New N']]), [['New N', 'Annie, Ann', ''], ['Ann A', 'Anna', ''], ['Ben B', 'Benny', 'New N, Cal']]);
  assert.deepEqual(starters(list, [['Zed', 'New N']])[3], ['New N', 'Zed', ''], 'a new name gets a row');
  assert.deepEqual(starters(list, [['Annie', 'Ben B']]), [['Ann', '', ''], ['Ann A', 'Anna', ''], ['Ben B', 'Benny, Annie', 'Ann, Cal']], 'a nickname belongs to one person');
  assert.deepEqual(starters([['ann a', 'Annie']], [['ann a', 'Ann A']]), [['Ann A', 'Annie', '']]);
  assert.deepEqual(starters([['Ann', '', 'Ann A'], ['Ann A']], [['Ann', 'Ann A']]), [['Ann A', 'Ann', '']]);
  assert.deepEqual(starters([['Ann A', 'Ann']], [], [['Ann', 'Ann A']]), [['Ann A', '', ''], ['Ann', '', 'Ann A']], 'the next upload must not read Ann as Ann A');
  assert.deepEqual(starters([['Ann A', 'Ann'], ['Ben B']], [], [['Ann', 'Ben B']]), [['Ann A', 'Ann', ''], ['Ben B', '', 'Ann']], 'Ann is still Ann A');
});

// Saves and undoes a change on rows in memory, the way saveNames and undoNames do before writing.
function apply(data, backups, merges, different = []) {
  const planned = backend.planNames(data, {merges: merges.map(([from, to]) => ({from, to})), different});
  assert.deepEqual(plain(planned.problems), []);
  const saved = backend.renameEverywhere(data, {rows: backups}, planned);
  data.schedule.rows = saved.schedule; data.requests.rows = saved.requests; data.roster.table.rows = data.roster.rows = saved.starters;
  return {counts: plain(saved.counts), backups: saved.backups, change: backend.lastChange({rows: saved.record}), planned};
}
const trimmed = data => plain({schedule: data.schedule.rows.map(r => r.slice(0, 7)), requests: data.requests.rows.map(r => r.slice(0, 5)), starters: data.roster.table.rows});

test('saving and undoing a change, with requests both people made', () => {
  const data = sheet({
    shifts: [...worked('Ann', 1, 2), ...worked('Ann A', 3), ...worked('Ben B', 4)],
    requests: [['Ann', 'July', 4, 2027], ['Ann A', 'July', 4, 2027], ['Ann', 'July', 5, 2027], ['Ann', 'July', 4, 2026]],
    starters: [['Ann A', 'Anna'], ['Ann'], ['Ben B', '', 'Ann']]
  });
  data.requests.rows[0][3] = new Date(2027, 5, 1, 9, 30);
  const before = trimmed(data);
  const month = JSON.stringify(data.schedule.rows.slice(0, 3));
  const saved = apply(data, [['then', 'March', 2027, 3, 0, month, '[]']], [['Ann', 'Ann A']]);
  assert.deepEqual(saved.counts, {shifts: 2, requestDays: 3, different: 0});
  assert.deepEqual(plain(saved.change.summary), ['Ann became Ann A (2 shifts, 3 days off).']);
  assert.deepEqual(plain(data.schedule.rows).map(r => r[4]), ['Ann A', 'Ann A', 'Ann A', 'Ben B']);
  assert.deepEqual(plain(data.requests.rows).map(r => [r[0], r[2], r[4]]), [['Ann A', 4, 2027], ['Ann A', 5, 2027], ['Ann A', 4, 2026]]);
  assert.deepEqual(JSON.parse(saved.backups[0][5]).map(r => r[4]), ['Ann A', 'Ann A', 'Ann A'], 'undoing an upload does not bring Ann back');

  // A shift replaced since, a starter and a nickname added since
  data.schedule.rows[1] = [2, 'March', 'Links', 'Early', 'Ann A', 'S:7-3', 2027, ''];
  data.roster.table.rows = [...data.roster.table.rows.map(r => r[0] === 'Ann A' ? [r[0], r[1] + ', Annie', r[2]] : r), ['Zed Z', '', '']];
  const undone = plain(backend.putNamesBack(data, {rows: saved.backups}, saved.change));
  assert.equal(undone.restored, 4);
  assert.deepEqual(undone.schedule.map(r => r[4]), ['Ann', 'Ann A', 'Ann A', 'Ben B']);
  assert.deepEqual(undone.requests.map(r => JSON.stringify(r.slice(0, 5))).sort(), before.requests.map(r => JSON.stringify(r)).sort());
  assert.deepEqual(undone.starters, [['Ann A', 'Anna, Annie', ''], ['Ann', '', ''], ['Ben B', '', 'Ann'], ['Zed Z', '', '']]);
  assert.deepEqual(JSON.parse(undone.backups[0][5]).map(r => r[4]), ['Ann', 'Ann', 'Ann A']);
});

test('undoing a new name', () => {
  const used = {shifts: worked('Ann', 1), starters: [['Ann', 'Annie'], ['Ben B']]};
  const data = sheet(used);
  const before = trimmed(data);
  const {change} = apply(data, [], [['Ann', 'New N']]);
  assert.deepEqual(plain(backend.putNamesBack(data, {rows: []}, change).starters), before.starters);
  data.schedule.rows.push([2, 'March', 'Links', 'Early', 'New N', 'S:7-3', 2027, '']);
  assert.deepEqual(plain(backend.putNamesBack(data, {rows: []}, change).starters), [...before.starters, ['New N', '', '']], 'a newer shift uses it');
});

test('the same save sent twice is already in place', () => {
  const data = sheet({shifts: [...worked('Ann', 1), ...worked('Ann A', 2), ...worked('Cal', 3)], starters: [['Ann A']]});
  const merges = [['Ann', 'Ann A']], different = [['Cal', 'Ann']];
  const {planned} = apply(data, [], merges, different);
  assert.equal(planned.inPlace, false);
  const again = backend.planNames(data, {merges: [{from: 'Ann', to: 'Ann A'}], different});
  assert.deepEqual([again.inPlace, again.request === planned.request], [true, true]);
});

// ---------- The real schedule (kept out of Git) ----------

const fixtures = fixturesFolder();
test('a real merge changes 39 rows and nothing else', {skip: fixtures ? false : 'the real schedule is not on this computer'}, () => {
  const {realTabs} = require('./google');
  const rows = realTabs()['Assigned Schedule'].slice(1);
  assert.equal(rows.length, 1363);
  const data = sheet({});
  data.schedule.rows = plain(rows);
  data.roster.rows = data.roster.table.rows = backend.seedRoster(data.schedule);
  // The nickname with the most shifts of its own
  const shiftsOf = name => rows.filter(r => r[4] === name).length;
  const [kept, old] = Object.entries(backend.SEED_NICKNAMES).map(([name, nicknames]) => [name, nicknames[0]]).sort((a, b) => shiftsOf(b[1]) - shiftsOf(a[1]))[0];
  const before = trimmed(data);
  const {counts, change} = apply(data, [], [[old, kept]]);
  assert.deepEqual(counts, {shifts: 39, requestDays: 0, different: 0});
  const after = trimmed(data);
  const changed = after.schedule.map((r, i) => [before.schedule[i], r]).filter(([a, b]) => JSON.stringify(a) !== JSON.stringify(b));
  assert.equal(changed.length, 39);
  changed.forEach(([a, b]) => assert.deepEqual([a[4], b], [old, Object.assign([...a], {4: kept})]));
  const undone = plain(backend.putNamesBack(data, {rows: []}, change));
  assert.deepEqual([undone.restored, undone.schedule.map(r => r.slice(0, 7))], [39, before.schedule]);
});
