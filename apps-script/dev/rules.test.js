// The schedule rules, run in Node. No Google service is involved.
//   node --test apps-script/dev/rules.test.js
const {test} = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const {loadBackend, fixturesFolder, knownNames} = require('./local');
const {makeWorkbook, monthSheet, zip} = require('./make-workbook');

const backend = loadBackend();
const plain = value => JSON.parse(JSON.stringify(value)); // objects from the backend come from another realm

const ROSTER = [['Ann A', ''], ['Ben B', 'Benny, Benn'], ['Cal C', ''], ['Dee D', 'Dee'], ['Dee E', ''], ['Coach Kim', 'Coach K']];
const finder = answers => backend.useAnswers({rows: ROSTER, table: {rows: ROSTER, width: 2}}, answers);

function readSheets(sheets, options) {
  return backend.readWorkbook(makeWorkbook(sheets, options).toString('base64'));
}
function readMonth(days, options, answers) {
  const found = backend.findMonthTabs(readSheets([monthSheet('March', 2027, days, options)], options));
  return plain(backend.readMonthTab(found.tabs[0], finder(answers).find));
}
function readDay(change, answers) {
  const result = readMonth({14: change}, {}, answers);
  return {...result, day: result.days[13], checks: result.checks.map(c => c.message), problems: result.problems.map(p => p.message)};
}
const people = list => list.map(p => `${p.slot} ${p.name} ${p.shift}`);

test('a clean month', () => {
  const result = readMonth();
  assert.equal(result.days.length, 31);
  assert.deepEqual(result.days[0], {day: 1, weekday: 'Monday', Links: [{slot: 'Early', name: 'Ann A', shift: '7-3'}], Harbor: [{slot: 'Early', name: 'Ben B', shift: '7-3'}], notes: []});
  assert.deepEqual([result.problems, result.checks, result.unknownNames], [[], [], []]);
});

test('names and shifts', () => {
  const cases = [
    ['Ann A 7-3, Ben B 9-6', ['Early Ann A 7-3', 'Late Ben B 9-6'], 0],
    ['7-3 Ann A, 9-6 Ben B', ['Early Ann A 7-3', 'Late Ben B 9-6'], 0],
    ['Ann A, 7-3, Ben B 9-6', ['Early Ann A 7-3', 'Late Ben B 9-6'], 0],
    ['Ann A, 7-3 Ben B 9-6', ['Early Ann A 7-3', 'Late Ben B 9-6'], 0],
    ['Ann A 8:30-6', ['Late Ann A 8:30-6'], 0],
    ['Ann A 7-12', ['Early Ann A 7-12'], 0],
    ['Ann A7-3 , , Ben   B. 10:30 - 6 (float), ', ['Early Ann A 7-3', 'Late Ben B 10:30-6'], 0],
    ['Ann A 7\u20133', ['Early Ann A 7-3'], 0],
    ['Ann A 7am-3pm', ['Early Ann A 7-3'], 0],
    ['ann a. 7-3', ['Early Ann A 7-3'], 0],
    ['Ann A 7-3 Ben B 9-6', ['Early Ann A 7-3', 'Late Ben B 9-6'], 1],
    ['7-3 Ann A 9-6 Ben B', ['Early Ann A 7-3', 'Late Ben B 9-6'], 1],
    ['Ann A 7-3\nBen B', ['Early Ann A 7-3', 'Late Ben B 9-6'], 2],
    ['Ann A, Ben B', ['Early Ann A 7-3', 'Late Ben B 9-6'], 2],
    ['Ann A 7-3, Ben B 9-(float)', ['Early Ann A 7-3', 'Late Ben B 9-6'], 1],
    ['Ann A 17-3', ['Early Ann A 7-3'], 1],
    ['Ann A 9-6, Ben B 9-6', ['Early Ben B 9-6', 'Late Ann A 9-6'], 1],
    ['Ann A 7-3, Ben B 7-2', ['Early Ann A 7-3', 'Late Ben B 7-2'], 1],
    ['', [], 0],
    ['Closed', [], 0],
    ['Links Closed', [], 0],
    ['closed for repairs', [], 0],
    ['Closed, Ann A', ['Early Ann A 7-3'], 1],
    ['Ann A 7-3, closed 10-2', ['Early Ann A 7-3'], 1]
  ];
  for (const [links, expected, checks] of cases) {
    const result = readDay({links, harbor: 'Cal C 7-3'});
    assert.deepEqual(people(result.day.Links), expected, links);
    assert.deepEqual([result.problems, result.checks.length], [[], checks], links + ' -> ' + result.checks);
  }
});

test('nobody is dropped without a word', () => {
  assert.deepEqual(readDay({links: 'Ann A 7-3, 9-6'}).problems, ['Mar 14, Links: "9-6" has no name beside it that I can read.']);
  assert.equal(readDay({links: 46206}).problems.length, 1);
  assert.deepEqual(readDay({links: 'Ann A 7-3, Ben B 9-6, Cal C 10-6', harbor: ''}).problems, ['Mar 14, Links: Ann A, Ben B and Cal C are all listed, but the site has room for two people per course.']);
  assert.deepEqual(readDay({harbor: 'Ann A 9-6'}).checks, ['Mar 14: Ann A is listed twice on the same day (Links 7-3 and Harbor 9-6).']);
  assert.deepEqual(readDay({links: 'Ann A 9-6, Cal C'}).checks[0], 'Mar 14, Links: Cal C has no shift time, so 9-6 will be used.');
});

test('nicknames, unknown names and answers', () => {
  const nickname = readDay({links: 'benny 7-3, Coach K. 9-6', harbor: 'Cal C 7-3'});
  assert.deepEqual(nickname.day.Links, [{slot: 'Early', name: 'Ben B', shift: '7-3', typed: 'benny'}, {slot: 'Late', name: 'Coach Kim', shift: '9-6', typed: 'Coach K'}]);

  const days = {3: {links: 'Zed  Z. 7-3'}, 9: {links: 'zed z 7-3'}, 10: {links: 'Bennie 7-3'}};
  assert.deepEqual(readMonth(days).unknownNames, [{name: 'Zed Z', days: [3, 9]}, {name: 'Bennie', days: [10]}]);
  const answers = {names: {'Zed Z': {newStarter: true}, Bennie: {starter: 'Ben B'}, 'Not Used': {newStarter: true}}};
  const answered = readMonth(days, {}, answers);
  assert.deepEqual(answered.unknownNames, []);
  assert.deepEqual(answered.days[2].Links[0], {slot: 'Early', name: 'Zed Z', shift: '7-3'});
  assert.deepEqual(answered.days[9].Links[0], {slot: 'Early', name: 'Ben B', shift: '7-3', typed: 'Bennie'});
  assert.equal(readMonth(days, {}, {names: {'Zed Z': {starter: 'Nobody'}, Bennie: {}}}).unknownNames.length, 2);

  const used = finder(answers);
  ['Zed Z', 'zed z.', 'Bennie'].forEach(used.find);
  assert.deepEqual(plain(used.rowsToSave()).slice(ROSTER.length), [['Zed Z', '']]);
  assert.deepEqual(plain(used.rowsToSave())[1], ['Ben B', 'Benny, Benn, Bennie']);
  assert.deepEqual(plain(finder(answers).rowsToSave()), ROSTER);
});

test('course notes', () => {
  const cases = [
    ['H- Opens late', ['Harbor'], 'Opens late'],
    ['L-A/B Morning', ['Links'], 'A/B Morning'],
    ['H/L- Big Tourney', ['Links', 'Harbor'], 'Big Tourney'],
    ['Night golf-H', ['Harbor'], 'Night golf-H'],
    ['Links opens at noon', ['Links'], 'Links opens at noon'],
    ['Harbor and Links open late', ['Links', 'Harbor'], 'Harbor and Links open late'],
    ['Ben B Float', ['Harbor'], 'Ben B Float'],
    ['Benny float', ['Harbor'], 'Benny float'],
    ['Ann Float', ['Links'], 'Ann Float'],
    ['  Pro-Am ', ['Links', 'Harbor'], 'Pro-Am']
  ];
  for (const [notes, courses, note] of cases) {
    assert.deepEqual(readDay({notes}).day.notes, [{courses, note}], notes);
  }
  const twoDees = readDay({links: 'Dee D 7-3', harbor: 'Dee E 7-3', notes: 'Dee Float'});
  assert.deepEqual(twoDees.day.notes[0].courses, ['Links'], 'a nickname is an exact match');
  const unclear = readDay({links: 'Coach Kim 7-3', harbor: 'Coach Zed 7-3', notes: 'Coach Float'});
  assert.deepEqual([unclear.day.notes[0].courses, unclear.checks.length], [['Links', 'Harbor'], 1]);
  assert.deepEqual(readDay({harbor: 'Closed', notes: 'Happy holidays!'}).day.notes[0].courses, ['Links']);
  assert.deepEqual(readDay({links: '', harbor: '', notes: 'Storm'}).day.notes[0].courses, ['Links', 'Harbor']);
  const merged = readMonth({5: {notes: 'Two day event'}}, {merges: ['E8:E9']});
  assert.deepEqual([merged.days[4].notes.length, merged.days[5].notes.length, merged.days[6].notes.length], [1, 1, 0]);
});

test('the color of a note\'s cell', () => {
  const rgb = color => `<fgColor rgb="FF${color}"/>`;
  const theme = (index, tint) => `<fgColor theme="${index}"${tint === undefined ? '' : ` tint="${tint}"`}/>`;
  const place = (text, fill, options) => {
    const {days, checks} = readMonth({14: {notes: {text, fill}}}, options);
    return [days[13].notes[0].courses.join('+'), checks.length];
  };
  const both = 'Links+Harbor';
  const cases = [
    ['Harbor', rgb('00B0F0'), theme(4), theme(4, 0.8), theme(4, 0.4), theme(8, 0.6), theme(8, -0.25), rgb('0000FF')],
    ['Links', rgb('00B050'), rgb('92D050'), theme(9), theme(9, 0.8), theme(9, 0.4), theme(9, -0.5)],
    [both, rgb('FFFF00'), rgb('FFC000'), rgb('FF0000'), rgb('7030A0'), rgb('FFFFFF'), rgb('000000'), rgb('808080'), rgb('FDFEFF'), theme(0), theme(1), theme(2, -0.1), theme(3), theme(7, 0.8), theme(4, 1), theme(9, -1), theme(99), '<fgColor indexed="64"/>', '<fgColor auto="1"/>', '<fgColor rgb="blue"/>', '']
  ];
  for (const [course, ...fills] of cases) for (const fill of fills) assert.deepEqual(place('Pro-Am', fill), [course, 0], course + ' ' + fill);

  const blue = rgb('00B0F0'), green = theme(9, 0.6);
  assert.deepEqual([place('H- Late', blue), place('Links late', green), place('H/L- Late', blue)], [['Harbor', 0], ['Links', 0], [both, 0]]);
  assert.deepEqual([place('L- Late', blue), place('Late-H', green), place('Links late', blue)], [['Links', 1], ['Harbor', 1], ['Links', 1]], 'the text wins, with a check');
  assert.equal(readMonth({14: {notes: {text: 'Links late', fill: blue}}}).checks[0].message, 'Mar 14: the note "Links late" is in the color for Harbor, but it says Links, so it goes on Links.');
  assert.deepEqual([place('Ben B Float', green), place('Ben B Float', rgb('FFFF00'))], [['Links', 0], ['Harbor', 0]], 'a float without a course color goes where the person works');
  assert.deepEqual(readDay({harbor: 'Closed', notes: {text: 'Dinner', fill: blue}}).day.notes[0].courses, ['Harbor']);
  const merged = readMonth({5: {notes: {text: 'Two day event', fill: blue}}}, {merges: ['E8:E9']});
  assert.deepEqual(merged.days.slice(4, 6).map(d => d.notes[0].courses), [['Harbor'], ['Harbor']]);

  // Styles or a theme that are missing or odd never stop an upload.
  for (const odd of [null, '', '<x/>', '<styleSheet><fills>', '<styleSheet><fills/><cellXfs/></styleSheet>', '<theme><clrScheme><dk1/></clrScheme></theme>']) {
    assert.deepEqual(place('Pro-Am', blue, {parts: {'xl/styles.xml': odd}}), [both, 0], 'styles: ' + odd);
    assert.deepEqual(place('Pro-Am', green, {parts: {'xl/theme/theme1.xml': odd}}), [both, 0], 'theme: ' + odd);
  }
  assert.deepEqual(place('Pro-Am', blue, {parts: {'xl/theme/theme1.xml': null}}), ['Harbor', 0], 'a plain color needs no theme');
});

test('days, dates and weekdays', () => {
  const messages = (days, options) => readMonth(days, options).problems.map(p => p.message);
  assert.deepEqual(messages({14: {missing: true}}), ['Mar 14 is missing from the March tab.']);
  assert.deepEqual(messages({14: {date: 13}}), ['Mar 13 is in the March tab more than once.', 'Mar 14 is missing from the March tab.']);
  assert.match(messages({1: {missing: true}, 2: {missing: true}, 3: {missing: true}, 4: {missing: true}})[0], /missing from the March tab: March 1, 2, 3 and 4\./);
  assert.match(messages({14: {date: null}})[0], /^Row 17 of the March tab has shifts but no date/);
  for (const date of [14, '14', '3/14/2027', 'Mar 14', 'March 14th, 2027', '14-Mar', '2027-03-14', {formula: 'B16+1', value: 46095}]) {
    assert.deepEqual(messages({14: {date}}), [], JSON.stringify(date));
  }
  assert.deepEqual(readDay({weekday: 'Mon'}).checks, ['Mar 14 is a Sunday, but the workbook says "Mon".']);
  assert.deepEqual(readDay({weekday: 'sun.'}).checks, []);
  assert.deepEqual(messages({}, {title: 'March 2028 SCHEDULE'}).slice(0, 1), ['The days of the week don\'t match March 2028. Is the year in the title right?']);
  const footnote = readMonth({}, {extraRows: [[null, null, 'Thank you all!']]});
  assert.deepEqual([footnote.problems.length, footnote.checks.length], [0, 1]);
  const empty = Object.fromEntries(Array.from({length: 31}, (_, i) => [i + 1, {links: '', harbor: ''}]));
  assert.deepEqual(messages(empty), ['March 2027 has no names in it yet.']);
});

test('columns are found by their headers', () => {
  const sheet = monthSheet('March', 2027, {2: {notes: 'H- Late start'}});
  sheet.rows = sheet.rows.map((row, i) => i < 2 ? row : [row[0], row[1], row[3], row[4], row[2]]);
  const tab = backend.findMonthTabs(readSheets([sheet])).tabs[0];
  const result = plain(backend.readMonthTab(tab, finder().find));
  assert.deepEqual([result.days[1].Links[0].name, result.days[1].Harbor[0].name, result.days[1].notes[0].note], ['Ann A', 'Ben B', 'Late start']);
  sheet.rows[2][2] = 'Member';
  const missing = backend.findMonthTabs(readSheets([sheet])).tabs[0];
  assert.deepEqual(plain(backend.readMonthTab(missing, finder().find)).problems, [{day: null, message: 'The March tab has no column with the heading "Harbor".'}]);
});

test('month tabs', () => {
  const names = sheets => {
    const found = backend.findMonthTabs(readSheets(sheets));
    return [plain(found.tabs.map(t => `${t.tab}: ${t.month} ${t.year}`)), plain(found.warnings)];
  };
  assert.deepEqual(names([
    monthSheet('June', 2026), monthSheet('December', 2026), monthSheet('January', 2027), {name: 'Sheet1', rows: []}, {name: 'Phone list', rows: [['Ann A', 5]]}
  ]), [['January: January 2027', 'December: December 2026'], []]);
  assert.deepEqual(names([monthSheet('January', 2027, {}, {title: 'Januray 2027 SCHEDULE'})])[0], ['January: January 2027']);
  assert.deepEqual(names([monthSheet('March', 2027, {}, {title: ''})]), [[], ['The tab "March" was left out, because the title in its top left cell does not say which year it is.']]);
  assert.match(names([monthSheet('January', 2027, {}, {title: 'January 2026 SCHEDULE'})])[1][0], /was left out, because its title says January 2026/);
  assert.match(names([monthSheet('March', 2027, {}, {tab: 'April'})])[1][0], /has the title March 2027/);
  assert.match(names([monthSheet('March', 2027), monthSheet('March', 2027, {}, {tab: 'March (2)'})])[1][0], /both titled March 2027/);
});

test('kinds of cell', () => {
  const [sheet] = plain(readSheets([{name: 'x', rows: [['a & <b>', {rich: ['Ann ', 'A 7-3']}, {inline: 'in "line"'}, {formula: 'A1&"x"', value: 'result'}, {formula: '1+1', value: 2}, null, 'line_x000D_end']]}]));
  assert.deepEqual(sheet.rows[0].cells, ['a & <b>', 'Ann A 7-3', 'in "line"', 'result', 2, null, 'line\rend']);
  assert.equal(readMonth({14: {date: 44634}}, {date1904: true}).days.length > 0, true);
});

test('files that are not workbooks', () => {
  const refused = file => {
    try { backend.readWorkbook(Buffer.from(file).toString('base64')); } catch (err) { return [err.uploadCode, err.message]; }
    return ['accepted'];
  };
  const oldExcel = Buffer.concat([Buffer.from([0xD0, 0xCF, 0x11, 0xE0]), Buffer.alloc(508)]);
  const good = makeWorkbook([monthSheet('March', 2027)]);
  const cases = [
    ['', /No workbook arrived/], ['hello', /not an Excel workbook/], [oldExcel, /older Excel file/],
    [Buffer.concat([oldExcel, Buffer.from('EncryptedPackage', 'utf16le')]), /protected with a password/],
    [zip({'word/document.xml': '<a/>'}), /not an Excel workbook/], [zip({'xl/workbook.bin': 'x'}), /\.xlsb/],
    [zip({'xl/workbook.xml': '<workbook><sheets>'}), /may be damaged/], [good.subarray(0, 900), /may be damaged/],
    [Buffer.alloc(2 * 1024 * 1024 + 10), /over 2 MB/]
  ];
  for (const [file, message] of cases) {
    const [code, text] = refused(file);
    assert.equal(code, 'BAD_FILE', String(message));
    assert.match(text, message);
  }
  assert.deepEqual(refused(good), ['accepted']);
});

test('what changes', () => {
  const shift = (day, course, slot, name, time) => ({day, course, slot, name, shift: time});
  const before = {shifts: [shift(1, 'Links', 'Early', 'Ann A', '7-3'), shift(1, 'Links', 'Late', 'Ben B', '9-6'), shift(2, 'Links', 'Early', 'Ann A', '7-3'), shift(3, 'Harbor', 'Early', 'Cal C', '9-6'), shift(4, 'Links', 'Late', 'Ben B', '9-6')], notes: [{day: 1, course: 'Links', note: 'Pro-Am'}, {day: 2, course: 'Links', note: 'Old'}, {day: 3, course: 'Links', note: 'A'}]};
  const after = {shifts: [shift(1, 'Links', 'Early', 'Ann A', '7-2'), shift(1, 'Links', 'Late', 'Cal C', '9-6'), shift(3, 'Harbor', 'Late', 'Cal C', '9-6'), shift(4, 'Links', 'Late', 'Ben B', '9-6'), shift(4, 'Harbor', 'Early', 'Ann A', '7-3')], notes: [{day: 1, course: 'Links', note: 'PRO-AM'}, {day: 3, course: 'Links', note: 'B'}, {day: 4, course: 'Links', note: 'New'}, {day: 4, course: 'Harbor', note: 'New'}]};
  assert.deepEqual(plain(backend.describeChanges('March', before, after)), [
    'Mar 1, Links: Cal C replaces Ben B (9-6).', 'Mar 1, Links: Ann A changes from 7-3 to 7-2.', 'Mar 2, Links: Ann A is removed (7-3).', 'Mar 2, Links: the note "Old" is removed.',
    'Mar 3, Harbor: Cal C (9-6) moves from the Early spot to the Late spot.', 'Mar 3, Links: the note changes from "A" to "B".', 'Mar 4, Harbor: Ann A is added (7-3).', 'Mar 4, Links and Harbor: the note "New" is added.'
  ]);
  assert.deepEqual(plain(backend.describeChanges('March', after, after)), []);
  const reversed = {shifts: after.shifts.slice().reverse(), notes: after.notes};
  assert.deepEqual([backend.sameMonth(after, reversed), backend.sameMonth(before, after), backend.sameMonth(after, {...after, notes: []})], [true, false, false]);
  assert.deepEqual(plain(backend.describeChanges('March', {shifts: [], notes: []}, after)), []);
  assert.deepEqual(plain(backend.describeChanges('March', {shifts: [], notes: [{day: 2, course: 'Links', note: 'Old'}]}, after)), ['Mar 2, Links: the note "Old" is removed.']);
});

test('the starter list is seeded without nicknames', () => {
  const nicknames = plain(backend.SEED_NICKNAMES);
  const [starter, [nickname]] = Object.entries(nicknames)[0];
  const row = name => [1, 'July', 'Links', 'Early', name, 'S:7-3', 2026];
  const rows = plain(backend.seedRoster({rows: [row('Zed Z'), row('zed z'), row(nickname)]}));
  const names = rows.map(r => r[0]);
  assert.deepEqual(names.filter(n => /^zed z$/i.test(n)), ['Zed Z']);
  assert.ok(!names.includes(nickname));
  assert.deepEqual(rows.find(r => r[0] === starter), [starter, nicknames[starter].join(', ')]);
  for (const name of Object.keys(nicknames)) assert.ok(names.includes(name), name);
});

// ---------- Edit Schedule ----------

const shift = (day, course, slot, name, time) => ({day, course, slot, name, shift: time});
const note = (day, course, text) => ({day, course, note: text});
const WAS = {shifts: [shift(1, 'Links', 'Early', 'Ann A', '7-3'), shift(1, 'Links', 'Late', 'Ben B', '9-float')], notes: [note(1, 'Links', 'Opens late')]};
function problemsWith(shifts, notes = [], newStarters = [], month = 'February') {
  return plain(backend.checkEdit({month, year: 2027, base: backend.asMonth(WAS), next: backend.asMonth({shifts, notes}), newStarters}));
}

test('a month to save is checked, apart from what was there already', () => {
  assert.deepEqual(problemsWith(WAS.shifts, WAS.notes), []);
  assert.deepEqual(problemsWith([...WAS.shifts, shift(28, 'Harbor', 'Early', 'Pat S', '8:30-5')], [note(28, 'Harbor', '=1+1')], ['Pat S']), []);
  assert.deepEqual(problemsWith([]), []);
  assert.deepEqual(problemsWith([shift(1, 'Links', 'Late', 'Cal C', '9-float')]), [], 'an odd time may stay when the person changes');
  assert.equal(problemsWith([shift(1, 'Links', 'Early', 'Ben B', '9-float')]).length, 1, 'but not in another spot');
  const wrong = [
    [shift(29, 'Links', 'Early', 'Ann A', '7-3'), 'One of the days is not in February 2027.'],
    [shift(1.5, 'Links', 'Early', 'Ann A', '7-3'), 'One of the days is not in February 2027.'],
    [shift('', 'Links', 'Early', 'Ann A', '7-3'), 'One of the days is not in February 2027.'],
    [null, 'One of the days is not in February 2027.'],
    [shift(2, 'Ocean', 'Early', 'Ann A', '7-3'), 'Feb 2: "Ocean" is not a course.'],
    [shift(2, 'Links', 'Noon', 'Ann A', '7-3'), 'Feb 2, Links: "Noon" is not Early or Late.'],
    [shift(2, 'Links', 'Early', ' ', '7-3'), 'Feb 2, Links: A name is empty.'],
    [shift(2, 'Links', 'Early', 'Ann, Ben', '7-3'), 'Feb 2, Links: Ann, Ben can\'t be used, because a name can\'t contain < > " | or a comma.'],
    [shift(2, 'Links', 'Early', 'Ann A', ''), 'Feb 2, Links: Ann A has no shift time.'],
    ...['7', '9-float', '7am-3pm', '7 - 3', '13-5', '7-3 9-6'].map(time => [shift(2, 'Links', 'Early', 'Ann A', time), `Feb 2, Links: "${time}" can't be read as a shift time. Please write it like 7-3 or 8:30-5.`]),
    [shift(1, 'Links', 'Late', 'Cal C', '9-6'), 'Feb 1, Links Late: there is room for one person, not Ben B and Cal C.'],
    [shift(1, 'Links', 'Early', 'Ann A', '7-2'), 'Feb 1, Links Early: Ann A is there twice.']
  ];
  for (const [row, message] of wrong) assert.deepEqual(problemsWith([...WAS.shifts, row]), [message], JSON.stringify(row));
  assert.deepEqual(problemsWith([], [note(30, 'Links', 'x'), note(3, 'Both', 'x')], ['']), ['One of the days is not in February 2027.', 'Feb 3: "Both" is not a course.', 'A name is empty.']);
});

test('a month that is not all there is never read as an empty month', () => {
  const whole = {month: 'March', year: 2027, base: WAS, ...WAS};
  assert.equal(backend.readEdit(whole).next.shifts.length, 2);
  const wrong = [{month: 'Mar'}, {year: 'x'}, {year: 20277}, {year: undefined}, {base: undefined}, {base: {shifts: []}}, {shifts: undefined}, {notes: undefined}, {shifts: 'none'}];
  for (const change of wrong) assert.throws(() => backend.readEdit({...whole, ...change}), {uploadCode: 'INVALID'}, JSON.stringify(change));
});

test('comparing two versions of a month ignores the order, extra spaces and empty notes', () => {
  const same = (a, b) => backend.sameMonth(backend.asMonth(a), backend.asMonth(b));
  const twoNotes = {...WAS, notes: [...WAS.notes, note(1, 'Links', 'Carts off')]};
  assert.ok(same(twoNotes, {...WAS, notes: twoNotes.notes.slice().reverse()}));
  assert.ok(!same(twoNotes, WAS), 'a second note in one place counts');
  const other = {shifts: [{shift: ' 9-float', name: 'Ben  B', slot: 'Late', course: 'Links', day: '1', date: 'Feb 1'}, WAS.shifts[0]], notes: [note(2, 'Links', ''), note(1, 'Links', 'Opens\nlate')]};
  assert.ok(same(WAS, other));
  assert.ok(!same(WAS, {...WAS, notes: []}));
  assert.ok(!same(WAS, {...WAS, shifts: [WAS.shifts[0], {...WAS.shifts[1], shift: '9-5'}]}));
});

test('saving a month changes only the rows that differ', () => {
  const row = (day, course, slot, name, time, month = 'March', old = '') => [day, month, course, slot, name, time && 'S:' + time, 2027, old];
  const rows = [row(1, 'Links', 'Early', 'Ann A', '7-3', 'February'), row(1, 'Links', 'Early', 'Ann A', '7-3', 'March', 'Ann'), row(1, 'Links', 'Early', 'Ann A', '8-4'), row(2, 'Links', 'Early', 'Ben B', '7-3'), row(1, 'Links', 'Early', 'Ann A', '7-3', 'April')];
  const table = {name: 'Assigned Schedule', width: 8, rows};
  const edited = shifts => plain(backend.editRows(table, 'March', 2027, backend.asMonth({shifts, notes: []}).shifts, backend.readShiftRow, s => [s.day, 'March', s.course, s.slot, s.name, 'S:' + s.shift, 2027]));
  assert.deepEqual(edited([shift(2, 'Links', 'Early', 'Cal C', '7-3'), shift(1, 'Harbor', 'Early', 'Dee D', '7-3'), shift(1, 'Links', 'Late', 'Ben B', '9-6'), shift(1, 'Links', 'Early', 'Ann A', '7-3')]),
    [rows[0], rows[1], row(1, 'Links', 'Late', 'Ben B', '9-6').slice(0, 7), row(1, 'Harbor', 'Early', 'Dee D', '7-3').slice(0, 7), row(2, 'Links', 'Early', 'Cal C', '7-3').slice(0, 7), rows[4]]);
  assert.deepEqual(edited([]), [rows[0], rows[4]]);

  // Rows the site can't show stay, and don't count when two versions are compared.
  const odd = [row('1/5/2027', 'Links', 'Early', 'Ann A', '7-3'), row(3, 'Links', 'Early', '', '7-3')];
  table.rows = [...odd, ...rows];
  assert.deepEqual(edited([]), [...odd, rows[0], rows[4]]);
  const seen = {shifts: [WAS.shifts[0], shift(1767225600000, 'Links', 'Early', 'Ann A', '7-3')], notes: []};
  const edit = backend.readEdit({month: 'March', year: 2027, base: seen, ...seen});
  assert.deepEqual(plain([edit.base.shifts, edit.next.shifts]), [[WAS.shifts[0]], [WAS.shifts[0]]]);
});

test('uploads and Edit Schedule keep their own backups', () => {
  const old = Array.from({length: 5}, (_, i) => ['upload ' + i, 'March', 2027, 0, 0, '[]', '[]']); // from before there was a "Made by" column
  const april = ['april', 'April', 2027, 0, 0, '[]', '[]', 'Edit Schedule'];
  const add = (rows, maker) => plain(backend.addBackup(rows, 'March', 2027, [], [], maker));
  const names = rows => rows.map(r => r[7] && r[1] === 'March' ? r[7] : r[0]);
  const saved = add(add([...old, april], 'Edit Schedule'), 'Edit Schedule');
  assert.deepEqual(names(saved), ['upload 0', 'upload 1', 'upload 2', 'upload 3', 'upload 4', 'april', 'Edit Schedule']);
  assert.deepEqual(names(add(saved, 'Upload')), ['upload 1', 'upload 2', 'upload 3', 'upload 4', 'april', 'Edit Schedule', 'Upload']);
  assert.equal(backend.newestBackup(saved, 'March', 2027, 'Upload')[0], 'upload 4');
});

test('a new starter is listed once, in any spelling', () => {
  const roster = {table: {rows: [['Ann A', '', ''], ['Ben B', 'Benny, Benn', '']], width: 3}};
  const added = plain(backend.addStarters(roster, ['ann a.', 'BENN', 'Pat S', 'pat s']));
  assert.deepEqual(added.rows, [...roster.table.rows, ['Pat S', '', '']]);
});

// ---------- Request Days Off ----------

const DAYS_OFF = [['Ann A', 'March', 4, 'then', 2027], ['Ann A', 'March', 4, 'then', ''], ['Ann A', 'March', 5, 'then', 2026], ['Ben B', 'March', 4, 'then', 2027], ['Ann A', 'April', 4, 'then', 2027], ['Old Name ', 'March', 30, 'then', '']];
const off = (name, add, remove, month = 'March') => ({year: 2027, month, name, add, remove});
const changed = (...changes) => plain(backend.changeDays(DAYS_OFF, backend.readDayChanges(changes), 'now'));

test('days off are added and removed one by one', () => {
  assert.deepEqual(changed(off('Ann A', [4, 5, 6, 6], [])), [...DAYS_OFF, ['Ann A', 'March', 5, 'now', 2027], ['Ann A', 'March', 6, 'now', 2027]]);
  assert.deepEqual(changed(off('Ann A', undefined, [4, 9])), DAYS_OFF.slice(2), 'also the row without a year, but nobody else\'s and no other month or year');
  assert.deepEqual(changed(off('Old Name ', [], [30]), off('Ben B', [7], [4]), off('Ben B', [1], [], 'May')), [...DAYS_OFF.slice(0, 3), DAYS_OFF[4], ['Ben B', 'March', 7, 'now', 2027], ['Ben B', 'May', 1, 'now', 2027]]);
  const again = [off('Ann A', [7], [4]), off('Ben B', [4], [4])];
  const once = changed(...again);
  assert.deepEqual(plain(backend.changeDays(once, backend.readDayChanges(again), 'later')), once, 'sending it twice does no harm');
});

test('days off that can\'t be right are refused', () => {
  const wrong = [undefined, [], 'x', [null], [off('', [1], [])], [off(undefined, [1], [])], [off('Ann A', [32], [])], [off('Ann A', ['x'], [])], [off('Ann A', 5, [])], [off('Ann A', [], '5')], [off('Ann A', [1], [], 'Mar')], [{...off('Ann A', [1], []), year: undefined}]];
  for (const changes of wrong) assert.throws(() => backend.readDayChanges(changes), {uploadCode: 'INVALID'}, JSON.stringify(changes));
  const check = (...changes) => backend.checkStarters(backend.readDayChanges(changes), ['Ann A']);
  check(off('Ann A', [1], []), off('Nobody', [], [1]));
  assert.throws(() => check(off('Ann A', [1], []), off('Nobody', [1], [])), {message: 'Nothing was saved, because Nobody is not in the list of starters.'});
});

test('days off for a whole year', () => {
  assert.deepEqual(plain(backend.daysOffByMonth([...DAYS_OFF, ['Ann A', '', 1, '', 2027]], 2027)), {March: {'Ann A': [4], 'Ben B': [4], 'Old Name ': [30]}, April: {'Ann A': [4]}});
  assert.deepEqual(plain(backend.daysOffByMonth(DAYS_OFF, null)).March['Ann A'], [4, 5]);
});

// ---------- Signing in ----------

test('who may ask for what, once signing in is required', () => {
  const own = loadBackend();
  own.roleOf = key => key || null; // signed keys are tested on Google
  const code = (action, key) => { const reply = own.refusal(action, key); return reply && JSON.parse(reply).code; };
  own.out = JSON.stringify;
  const anyone = ['getSchedule', 'getYear', 'getCourseNotes', 'getRequests', 'getRoster', 'saveDaysOff'];
  const scheduler = ['saveMonth', 'undoMonth', 'something new', undefined];
  const tools = ['previewUpload', 'publishUpload', 'undoUpload', 'reviewNames', 'previewNames', 'saveNames', 'undoNames'];
  const oldPage = ['submitRequest', 'clearMonth', 'appendEntries', 'saveCourseNote'];
  for (const off of [undefined, '', 'no']) {
    own.SETTINGS = {REQUIRE_SIGN_IN: off};
    for (const action of [...anyone, ...scheduler, ...oldPage]) assert.equal(code(action), null);
  }
  own.SETTINGS = {REQUIRE_SIGN_IN: ' Yes '};
  const each = (actions, expected) => { for (const action of actions) assert.deepEqual([undefined, 'starter', 'scheduler', 'tools'].map(key => code(action, key)), expected, action); };
  each(anyone, ['SIGN_IN', null, null, null]);
  each(scheduler, ['SIGN_IN', 'NOT_ALLOWED', null, null]);
  each(tools, ['SIGN_IN', 'NOT_ALLOWED', 'NOT_ALLOWED', null]);
  each(oldPage, ['SIGN_IN', 'SIGN_IN', 'SIGN_IN', 'SIGN_IN']);
});

test('a JSON request reaches the older code as text', () => {
  assert.deepEqual(plain(backend.asParameters({action: 'x', key: 'secret', year: 2027, month: null, days: '', entries: [{a: 1}]})), {action: 'x', year: '2027', days: '', entries: '[{"a":1}]'});
  const body = contents => plain(backend.jsonBody({postData: {contents}}));
  assert.deepEqual([body('{"action":"x"}'), body('{"action":5}'), body('[]'), body('null'), body('a=b'), plain(backend.jsonBody({}))], [{action: 'x'}, null, null, null, null, null]);
});

test('only the live files can be uploaded by clasp', () => {
  const lines = fs.readFileSync(path.join(__dirname, '../.claspignore'), 'utf8').split(/\r?\n/).filter(Boolean);
  assert.deepEqual(lines, ['**/**', '!appsscript.json', '!Code.js', '!Xlsx.js', '!Parser.js', '!Upload.js', '!Names.js', '!Month.js', '!DaysOff.js', '!SignIn.js']);
});

// ---------- The real workbooks, when they are on this computer ----------

const fixtures = fixturesFolder();
const realTest = (name, body) => test(name, {skip: fixtures ? false : 'the real workbooks are not on this computer'}, body);
const live = name => JSON.parse(fs.readFileSync(path.join(fixtures, 'live', name + '.json'), 'utf8'));

function replay(file, month, year, leaveOut, answers = {names: {}}) {
  const entries = fs.readdirSync(path.join(fixtures, 'live')).filter(f => f !== 'notes.json').flatMap(f => live(f.replace('.json', '')).entries);
  const schedule = {name: 'Assigned Schedule', rows: entries.map(e => [Number(e.date.split(' ')[1]), e.month, e.course, e.slot, e.name, 'S:' + e.shift, e.year])};
  const notes = {name: 'Course Notes', rows: live('notes').notes.map(n => [n.month, n.day, n.course, n.note, n.year])};
  const rows = backend.seedRoster(schedule).filter(r => r[0] !== leaveOut);
  const find = backend.useAnswers({rows, table: {rows, width: 2}}, {names: {...knownNames(), ...answers.names}}).find;
  const workbook = backend.readWorkbook(fs.readFileSync(path.join(fixtures, file)).toString('base64'));
  const tab = backend.findMonthTabs(workbook).tabs.find(t => t.month === month && t.year === year);
  const result = backend.readMonthTab(tab, find);
  const next = backend.uploadedMonth(result.days), current = backend.storedMonth(schedule, notes, month, year);
  return plain({result, next, current, changes: backend.describeChanges(month, current, next)});
}
const flat = (list, ...keys) => list.map(item => keys.map(k => item[k]).join('|').toLowerCase()).sort();

realTest('December 2026 and January 2027 match the live site, apart from the notes placed by color', () => {
  // The site had these days' notes on both courses, because uploads used to ignore the color.
  const oneCourse = {December: {5: 'Links', 8: 'Links', 21: 'Harbor', 22: 'Links', 31: 'Links'}, January: {3: 'Harbor', 4: 'Links', 23: 'Harbor', 24: 'Links'}};
  for (const [month, year, shifts, notes] of [['December', 2026, 104, 11], ['January', 2027, 100, 17]]) {
    const placed = oneCourse[month];
    const {result, next, current, changes} = replay('workbook.xlsx', month, year);
    assert.deepEqual([next.shifts.length, next.notes.length, result.problems, result.unknownNames, result.checks.filter(c => c.message.includes('color')), changes.length], [shifts, notes, [], [], [], Object.keys(placed).length]);
    assert.deepEqual(next.shifts.map(s => Object.values(s).join('|')).sort(), current.shifts.map(s => Object.values(s).join('|')).sort());
    const corrected = current.notes.filter(n => !placed[n.day] || n.course === placed[n.day]);
    assert.deepEqual(flat(next.notes, 'day', 'course', 'note'), flat(corrected, 'day', 'course', 'note'));
  }
});

realTest('a name missing from the starter list is asked about', () => {
  // Someone whose only shift anywhere is in January
  const counts = {};
  for (const file of fs.readdirSync(path.join(fixtures, 'live')).filter(f => f !== 'notes.json')) {
    for (const entry of live(file.replace('.json', '')).entries) (counts[entry.name] = counts[entry.name] || []).push(entry);
  }
  const [only] = Object.values(counts).find(list => list.length === 1 && list[0].month === 'January' && list[0].year === 2027);
  const unknown = replay('workbook.xlsx', 'January', 2027, only.name);
  assert.deepEqual(unknown.result.unknownNames, [{name: only.name, days: [Number(only.date.split(' ')[1])]}]);
  const answered = replay('workbook.xlsx', 'January', 2027, only.name, {names: {[only.name]: {newStarter: true}}});
  assert.deepEqual([answered.result.unknownNames, answered.changes.filter(c => !c.includes(': the note '))], [[], []]);
});

// The spec lists how each of these months differs from the live site. The list names people, so only its
// length and a fingerprint are kept here. If one fails, compare the printed list with the spec.
realTest('the other months differ only where the spec says', () => {
  const expected = {
    July: [9, '222d2ededfba8eca'],
    August: [5, '9522d7e71d3a9f82'],
    September: [7, '7c9a369b7b74832a'],
    October: [5, 'b3a454360df5b80e'],
    November: [4, '3144e99b0a550cc0']
  };
  const files = {September: 'workbook_sept.xlsx', October: 'workbook_oct.xlsx'};
  for (const [month, wanted] of Object.entries(expected)) {
    const {result, changes} = replay(files[month] || 'workbook.xlsx', month, 2026);
    // The October notes on the site were typed separately, so they are not compared.
    const lines = month === 'October' ? changes.filter(c => !c.includes(': the note ')) : changes;
    assert.deepEqual([result.problems, result.unknownNames], [[], []], month);
    const fingerprint = crypto.createHash('sha256').update(lines.join('\n')).digest('hex').slice(0, 16);
    assert.deepEqual([lines.length, fingerprint], wanted, month + '\n' + lines.join('\n'));
  }
});

realTest('the January to June 2026 tabs parse but are not offered', () => {
  const workbook = backend.readWorkbook(fs.readFileSync(path.join(fixtures, 'workbook.xlsx')).toString('base64'));
  const found = backend.findMonthTabs(workbook);
  assert.deepEqual(plain(found.tabs.map(t => t.month + ' ' + t.year)), ['January 2027', 'December 2026', 'November 2026', 'August 2026', 'July 2026']);
  assert.deepEqual(plain(found.warnings), []);
  for (const sheet of workbook.slice(0, 6)) {
    const tab = {tab: sheet.name, month: backend.monthIn(sheet.name), year: 2026, sheet, columns: backend.findColumns(sheet)};
    assert.deepEqual(plain(backend.readMonthTab(tab, finder().find).problems), [], sheet.name);
  }
});
