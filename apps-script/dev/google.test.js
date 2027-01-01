// Saving, passwords, locks, backups and undo, tested on real Google Apps Script and a real Sheet.
//   node apps-script/dev/google.js push
//   node --test apps-script/dev/google.test.js
// The tests share one Sheet and run one after another, which takes a few minutes. Don't run two at once:
// while one request adds or removes a tab, Google can fail another with "Sheet not found".
const {test, before} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const {fixturesFolder, loadBackend, knownNames} = require('./local');
const {makeWorkbook, monthSheet} = require('./make-workbook');
const {project, post, hook, realTabs, HEADERS, PASSWORD} = require('./google');

const configured = Boolean(project());
const fixtures = fixturesFolder();
const googleTest = (name, body, needs = true) => test(name, {skip: !configured ? 'there is no test project on this computer' : !needs ? 'the real workbooks are not on this computer' : false}, body);

// ---------- Invented data ----------

const SCHEDULE = 'Assigned Schedule', NOTES = 'Course Notes';
const shiftRow = (day, month, course, slot, name, shift, year) => [day, month, course, slot, name, shift === '' ? '' : 'S:' + shift, year];
const TABS = {
  [SCHEDULE]: [HEADERS[SCHEDULE],
    shiftRow(1, 'February', 'Links', 'Early', 'Ann A', '7-3', 2027),
    shiftRow(1, 'March', 'Links', 'Early', 'Old Person', '7-3', 2027),
    shiftRow(1, 'March', 'Links', 'Late', 'Ben B', '9-6', 2027),
    shiftRow(1, 'March', 'Links', 'Early', 'Last Year', '7-3', 2026),
    shiftRow(2, 'March', 'Harbor', 'Early', 'Blank Year', '7-3', ''),
    shiftRow(5, 'April', 'Harbor', 'Late', 'Ben B', '8:30-6', 2027),
    shiftRow(6, 'April', 'Harbor', 'Late', 'Cal C', '', 2027)],
  [NOTES]: [HEADERS[NOTES], ['March', 1, 'Links', 'Old note', 2027], ['March', 1, 'Links', 'Note from 2026', 2026], ['April', 2, 'Harbor', '11:00', 2027], ['April', 3, 'Harbor', '=1+1', 2027]],
  Requests: [HEADERS.Requests, ['Ann A', 'March', 4, 'some time', 2027], ['Ben B', 'March', 4, 'some time', '']],
  Starters: [['Name', 'Also written as'], ['Ann A', ''], ['Ben B', 'Benny'], ['Cal C', '']]
};
const without = (...names) => Object.fromEntries(Object.entries(TABS).filter(([name]) => !names.includes(name)));
const file = (days, options) => makeWorkbook([monthSheet('March', 2027, days, options)]).toString('base64');
const upload = (action, fileBase64, extra) => ({action, password: PASSWORD, fileName: 'test.xlsx', fileBase64, ...extra});
const publish = (days, extra) => post(upload('publishUpload', file(days), {tab: 'March', ...extra}));
const undo = {action: 'undoUpload', password: PASSWORD, year: 2027, month: 'March'};
const contents = () => hook('contents');
const others = (rows, column, yearColumn) => rows.filter(r => !(r[column] === 'March' && r[yearColumn] === 2027));
async function getJson(params) {
  const reply = await fetch(project().url + '?' + new URLSearchParams(params));
  return {text: await reply.text(), type: reply.headers.get('content-type')};
}

// ---------- Tests ----------

before(async () => { if (configured) await hook('reset', {tabs: TABS}); });

googleTest('text stays text', async () => {
  const texts = ['=1+1', '+5', '-5 x', '@x', '7-3', '12:00', '11:00 AM', '1/2', 'TRUE', '007', 'S:7-3', "'tis", '$5', '10%', '[{"a":1}]', '=HYPERLINK("http://x","y")', '2 day event', 'March', 'Jan 5'];
  const result = await hook('textProbe', {texts});
  assert.deepEqual(result.filter(r => !r.kept), []);
  assert.equal(result[0].plain, 'formula', 'without protection this would be a formula');
});

googleTest('preview saves nothing and says what would change', async () => {
  const before = await contents();
  const reply = await post(upload('previewUpload', file({1: {links: 'Ann A 7-3, Benny 9-6', notes: 'H- Late start'}})));
  assert.deepEqual([reply.status, reply.tab, reply.month, reply.year, reply.currentCount, reply.newCount, reply.canPublish], ['success', 'March', 'March', 2027, 2, 63, true]);
  assert.deepEqual(Object.keys(reply), ['status', 'tabs', 'tab', 'month', 'year', 'currentCount', 'newCount', 'days', 'changes', 'problems', 'checks', 'unknownNames', 'starters', 'canPublish']);
  assert.deepEqual(reply.days[0], {day: 1, weekday: 'Monday', Links: [{slot: 'Early', name: 'Ann A', shift: '7-3'}, {slot: 'Late', name: 'Ben B', shift: '9-6', typed: 'Benny'}], Harbor: [{slot: 'Early', name: 'Ben B', shift: '7-3'}], notes: [{courses: ['Harbor'], note: 'Late start'}]});
  assert.deepEqual(reply.changes.slice(0, 4), ['Mar 1, Links: Ann A replaces Old Person (7-3).', 'Mar 1, Harbor: Ben B is added (7-3).', 'Mar 1, Links: the note "Old note" is removed.', 'Mar 1, Harbor: the note "Late start" is added.']);
  assert.deepEqual([reply.tabs, reply.starters], [[{tab: 'March', month: 'March', year: 2027}], ['Ann A', 'Ben B', 'Cal C']]);
  assert.deepEqual(await contents(), before);
});

googleTest('a save that breaks partway leaves everything as it was', async () => {
  const request = upload('publishUpload', file({1: {links: 'Zed Z 7-3', notes: 'New'}}), {tab: 'March', answers: {names: {'Zed Z': {newStarter: true}}}});
  // First with a Starters tab and no Backups tab, then the other way round, so each is both created and kept.
  const backups = [['Saved at', 'Month', 'Year', 'Shifts', 'Notes', 'Schedule rows', 'Note rows'], ['earlier', 'March', 2027, 0, 0, '[]', '[]']];
  for (const [tabs, writes] of [[TABS, [1, 2, 3, 4]], [{...without('Starters'), Backups: backups}, [1, 4]]]) {
    await hook('reset', {tabs});
    const report = await hook('breakEachWrite', {request, writes});
    assert.equal(report.length, writes.length * 2);
    for (const run of report) {
      assert.deepEqual([run.code, run.unchanged], ['SERVER', true], JSON.stringify(run));
      assert.match(run.message, /nothing was saved/);
    }
  }
  await hook('reset', {tabs: TABS});
});

googleTest('a save that cannot be put back says so, and Undo repairs it', async () => {
  const request = upload('publishUpload', file({1: {links: 'Zed Z 7-3', notes: 'New'}}), {tab: 'March', answers: {names: {'Zed Z': {newStarter: true}}}});
  const [backupOnly, ...broken] = await hook('breakForGood', {request, undo, tabs: TABS, writes: [1, 2, 3, 4]});
  // Only the backup was touched, so the month is fine and Undo would go back too far.
  assert.deepEqual([backupOnly.code, backupOnly.monthUnchanged], ['SERVER', true]);
  assert.match(backupOnly.message, /nothing was saved/);
  assert.equal(broken.length, 3);
  for (const result of broken) {
    assert.deepEqual([result.code, result.monthUnchanged, result.undo, result.undone], ['PARTIAL', false, 'success', true], JSON.stringify(result));
    assert.doesNotMatch(result.message, /nothing was saved/);
  }
  await hook('reset', {tabs: TABS});
});

googleTest('after a save that stopped partway, Undo still brings back the month from before it', async () => {
  const requests = {
    publish: upload('publishUpload', file({1: {links: 'Cal C 7-3', notes: 'New'}}), {tab: 'March'}),
    other: upload('publishUpload', file({1: {links: 'Cal C 9-5', notes: 'Newer'}}), {tab: 'March'}),
    undo, clear: {action: 'clearMonth', month: 'March', year: 2027}
  };
  const step = (request, write = 0, forGood = true) => ({request, write, forGood});
  const runs = [
    [step('publish', 2), step('publish'), step('undo')],
    [step('publish', 2), step('publish', 1), step('publish', 1, false), step('publish'), step('undo')],
    [step('publish'), step('undo', 1), step('publish'), step('undo')],
    // Once the month is whole again, the next publish backs it up as usual.
    [step('publish', 4), step('publish'), step('other'), step('undo')],
    [step('publish', 2), step('undo'), step('publish'), step('other'), step('undo')],
    [step('publish', 2), step('clear'), step('publish'), step('undo')]
  ];
  assert.deepEqual(await hook('runSteps', {tabs: TABS, requests, runs}), [
    {replies: ['PARTIAL', 'success', 'success'], restored: 2, asBefore: true},
    {replies: ['PARTIAL', 'PARTIAL', 'SERVER', 'success', 'success'], restored: 2, asBefore: true},
    {replies: ['success', 'PARTIAL', 'success', 'success'], restored: 2, asBefore: true},
    {replies: ['PARTIAL', 'success', 'success', 'success'], restored: 62, asBefore: false},
    {replies: ['PARTIAL', 'success', 'success', 'success', 'success'], restored: 62, asBefore: false},
    {replies: ['PARTIAL', 'success', 'success', 'success'], restored: 0, asBefore: false}
  ]);
  await hook('reset', {tabs: TABS});
});

googleTest('publish, new starters and nicknames, then undo', async () => {
  const before = await contents();
  const days = {1: {links: 'Zed Z 7-3, Bennie 9-6', notes: '=1+1'}, 2: {notes: '11:00'}, 3: {notes: '@home - 7-3'}, 4: {notes: 'L- +5 carts'}};
  assert.equal((await publish(days)).code, 'INVALID');
  assert.deepEqual(await contents(), before);

  const answers = {names: {'Zed Z': {newStarter: true}, Bennie: {starter: 'Ben B'}}};
  assert.deepEqual(await publish(days, {answers}), {status: 'success', month: 'March', year: 2027, saved: 63, notesSaved: 7, replaced: 2});
  const after = await contents();
  assert.deepEqual(others(after[SCHEDULE], 1, 6), others(before[SCHEDULE], 1, 6));
  assert.deepEqual(others(after[NOTES], 0, 4), others(before[NOTES], 0, 4));
  assert.deepEqual(after.Requests, before.Requests);
  assert.deepEqual(after[SCHEDULE].filter(r => r[1] === 'March' && r[6] === 2027).slice(0, 3), [shiftRow(1, 'March', 'Links', 'Early', 'Zed Z', '7-3', 2027), shiftRow(1, 'March', 'Links', 'Late', 'Ben B', '9-6', 2027), shiftRow(1, 'March', 'Harbor', 'Early', 'Ben B', '7-3', 2027)]);
  assert.deepEqual(after[NOTES].filter(r => r[0] === 'March' && r[4] === 2027).map(r => r[3]), ['=1+1', '=1+1', '11:00', '11:00', '@home - 7-3', '@home - 7-3', '+5 carts']);
  assert.deepEqual(after.Starters, [['Name', 'Also written as', 'Not the same as'], ['Ann A', '', ''], ['Ben B', 'Benny, Bennie', ''], ['Cal C', '', ''], ['Zed Z', '', '']]);
  assert.equal(after.Backups.length, 2);
  // The browser may send the same request again. Undo, below, must still bring back the original month.
  assert.deepEqual(await publish(days, {answers}), {status: 'success', month: 'March', year: 2027, saved: 63, notesSaved: 7, replaced: 63, unchanged: true});
  assert.deepEqual(await contents(), after);

  const page = JSON.parse((await getJson({action: 'getSchedule', month: 'March', year: 2027})).text);
  assert.deepEqual([page.entries.length, page.entries[1]], [63, {date: 'Mar 1', month: 'March', year: 2027, course: 'Links', slot: 'Late', name: 'Ben B', shift: '9-6'}]);
  const again = await post(upload('previewUpload', file(days)));
  assert.deepEqual([again.changes, again.unknownNames, again.canPublish], [[], [], true], 'the answers are remembered');

  for (let press = 1; press <= 2; press++) {
    assert.deepEqual(await post(undo), {status: 'success', restored: 2, notesRestored: 1});
    const undone = await contents();
    const sorted = rows => rows.map(r => JSON.stringify(r)).sort();
    assert.deepEqual(sorted(undone[SCHEDULE]), sorted(before[SCHEDULE]));
    assert.deepEqual(sorted(undone[NOTES]), sorted(before[NOTES]));
  }
});

googleTest('five backups are kept for each month', async () => {
  await hook('reset', {tabs: without(NOTES)});
  assert.equal((await post(undo)).code, 'NO_BACKUP');
  assert.equal((await post(upload('publishUpload', makeWorkbook([monthSheet('April', 2027)]).toString('base64'), {tab: 'April'}))).status, 'success');
  for (let i = 1; i <= 6; i++) assert.equal((await publish({1: {links: `Ann A 7-3, Cal C 9-${i}`}})).status, 'success');
  const {Backups} = await contents();
  assert.deepEqual(Backups.slice(1).map(r => [r[1], r[2], r[3]]), [['April', 2027, 2], ...Array(5).fill(['March', 2027, 63])]);
  assert.deepEqual(await post(undo), {status: 'success', restored: 63, notesRestored: 0});
  const restored = (await contents())[SCHEDULE].find(r => r[1] === 'March' && r[6] === 2027 && r[4] === 'Cal C');
  assert.equal(restored[5], 'S:9-5');
});

googleTest('the schedule tab grows past the 1000 rows a new tab starts with', async () => {
  const filler = Array.from({length: 960}, (_, i) => shiftRow(1 + i % 28, 'July', 'Links', 'Early', 'Person ' + String.fromCharCode(65 + i % 26), '7-3', 2028 + Math.floor(i / 28)));
  await hook('reset', {tabs: {}}); // so that the tab is new
  await hook('reset', {tabs: {...TABS, [SCHEDULE]: [HEADERS[SCHEDULE], ...filler]}});
  assert.equal((await publish()).saved, 62);
  const rows = (await contents())[SCHEDULE];
  assert.deepEqual([rows.length, rows.slice(1, 961)], [1023, filler]);
});

googleTest('every refusal has its code and saves nothing', async () => {
  await hook('reset', {tabs: TABS});
  const before = await contents();
  const refuse = async (code, request, message) => {
    const reply = await post(request);
    assert.deepEqual([reply.status, reply.code, Object.keys(reply)], ['error', code, ['status', 'code', 'message']], JSON.stringify(reply));
    assert.match(reply.message, message || /./);
    assert.ok(!JSON.stringify(reply).includes(PASSWORD));
  };
  const good = file();
  await Promise.all([
    refuse('BAD_FILE', upload('previewUpload', Buffer.from('hello').toString('base64')), /not an Excel workbook/),
    refuse('BAD_FILE', upload('previewUpload', makeWorkbook([{name: 'Sheet1', rows: []}]).toString('base64')), /no month/),
    refuse('BAD_FILE', upload('previewUpload', good, {tab: 'May'}), /no month tab called "May"/),
    refuse('INVALID', upload('publishUpload', good), /no month was chosen/)
  ]);
  await refuse('INVALID', upload('publishUpload', file({14: {missing: true}}), {tab: 'March'}), /Mar 14 is missing/);
  await refuse('INVALID', upload('publishUpload', file({14: {links: 'Zed Z 7-3'}}), {tab: 'March'}), /who Zed Z is/);
  await refuse('NO_BACKUP', undo);

  const held = hook('holdLock', {ms: 9000});
  while (!(await hook('isHeld'))) await new Promise(done => setTimeout(done, 200));
  await Promise.all([refuse('BUSY', upload('publishUpload', good, {tab: 'March'})), refuse('BUSY', undo),
    getJson({action: 'clearMonth', month: 'March', year: 2027}).then(reply => assert.equal(JSON.parse(reply.text).code, 'BUSY'))]);
  await held;

  await hook('setProperty', {name: 'ADMIN_PASSWORD', value: null});
  await refuse('NOT_CONFIGURED', upload('previewUpload', good));
  await hook('setProperty', {name: 'ADMIN_PASSWORD', value: PASSWORD});
  await hook('setProperty', {name: 'SHEET_ID', value: null});
  await refuse('NOT_CONFIGURED', upload('previewUpload', good));
  await hook('setProperty', {name: 'SHEET_ID', value: 'the test Sheet'});

  for (let i = 1; i <= 5; i++) await refuse('BAD_PASSWORD', {...undo, password: i === 1 ? undefined : 'wrong ' + i});
  await refuse('TOO_MANY_TRIES', upload('publishUpload', good, {tab: 'March'}));
  assert.deepEqual(await contents(), before);
  await hook('reset', {tabs: TABS});
});

googleTest('the password only works in a POST body', async () => {
  const before = await contents();
  const reply = await getJson({action: 'undoUpload', password: PASSWORD, year: 2027, month: 'March'});
  assert.deepEqual(JSON.parse(reply.text), {status: 'error', message: 'Unknown action'});
  assert.deepEqual(await contents(), before);
});

googleTest('getRoster answers as JSONP, before and after the Starters tab exists', async () => {
  const reply = await getJson({action: 'getRoster', callback: 'cb_1'});
  assert.equal(reply.text, 'cb_1({"status":"success","starters":["Ann A","Ben B","Cal C"]})');
  assert.match(reply.type, /javascript/);
  await hook('reset', {tabs: without('Starters')});
  const seeded = JSON.parse((await getJson({action: 'getRoster'})).text).starters;
  const {SEED_STARTERS, SEED_NICKNAMES} = loadBackend();
  assert.ok(seeded.includes('Old Person') && SEED_STARTERS.every(name => seeded.includes(name)));
  assert.ok(!Object.values(SEED_NICKNAMES).flat().some(name => seeded.includes(name)));
  assert.ok(!('Starters' in await contents()), 'reading does not create the tab');
  await hook('reset', {tabs: TABS});
});

googleTest('the existing actions behave as they do in the live script', async () => {
  const entries = JSON.stringify([{date: 'Mar 9', course: 'Links', slot: 'Early', name: 'Ann A', shift: '7-3'}, {date: 'Tue Mar 10', course: 'Harbor', slot: 'Late', name: 'Ben B', shift: ''}, {date: 'x', name: 'No Day'}, {date: 'Mar 11', name: ''}]);
  const requests = [
    {action: 'getSchedule', month: 'March', year: '2027'}, {action: 'getSchedule', month: 'March'}, {action: 'getSchedule', month: 'May', year: '2027'},
    {action: 'getCourseNotes'}, {action: 'getCourseNotes', month: 'March', year: '2026'}, {action: 'getRequests', month: 'March', year: '2027'}, {action: 'getRequests', month: 'March'},
    {action: 'submitRequest', name: 'Ann A', month: 'March', days: '1,2,x', year: '2027'}, {action: 'submitRequest', name: 'Ben B', month: 'March', days: ''},
    {action: 'saveCourseNote', month: 'March', day: '1', course: 'Links', note: 'Changed', year: '2027'}, {action: 'saveCourseNote', month: 'April', day: '2', course: 'Harbor', note: '', year: '2027'}, {action: 'saveCourseNote', month: 'May', day: '2', course: 'Harbor', note: 'No year'},
    {action: 'clearMonth', month: 'March', year: '2027'}, {action: 'appendEntries', month: 'March', year: '2027', entries}, {action: 'appendEntries', month: 'March', entries}, {action: 'appendEntries', month: 'March', entries: 'broken'},
    {action: 'clearMonth', month: 'April'}, {action: 'nothing'}, {}
  ];
  const report = await hook('compareWithLive', {tabs: without('Starters'), requests});
  assert.equal(report.length, requests.length);
  assert.deepEqual(report.filter(r => !r.same), []);
}, fixtures);

// ---------- Clean Up Names ----------

const ann = [shiftRow(1, 'March', 'Links', 'Early', 'Ann', '7-3', 2027), shiftRow(2, 'March', 'Harbor', 'Late', 'Ann A', '9-6', 2027)];
const NAME_TABS = {
  [SCHEDULE]: [HEADERS[SCHEDULE], ...ann,
    shiftRow(5, 'April', 'Links', 'Early', 'Ann', '7-3', 2027), shiftRow(6, 'April', 'Harbor', 'Late', 'Ben B', '', 2027), shiftRow(7, 'March', 'Links', 'Early', 'Ann', '8:30-5', '')],
  [NOTES]: TABS[NOTES],
  Requests: [HEADERS.Requests, ['Ann', 'July', 4, 'first', 2027], ['Ann A', 'July', 4, 'second', 2027], ['Ann', 'July', 5, 'third', 2027], ['Ben B', 'July', 6, 'fourth', '']],
  Starters: [['Name', 'Also written as'], ['Ann A', 'Anna'], ['Ben B', 'Benny']],
  Backups: [['Saved at', 'Month', 'Year', 'Shifts', 'Notes', 'Schedule rows', 'Note rows'], ['earlier', 'March', 2027, 1, 0, JSON.stringify([ann[0]]), '[]']]
};
const COLUMNS = {[SCHEDULE]: 7, [NOTES]: 5, Requests: 5, Starters: 3};
const names = (action, extra) => post({action, password: PASSWORD, ...extra});
const merge = {merges: [{from: 'Ann', to: 'Ann A'}], different: [['Ben B', 'Ann A']]};
const version = async () => (await names('reviewNames')).version;
const whoWorks = tabs => tabs[SCHEDULE].slice(1).map(r => `${r[1]} ${r[0]} ${r[4]}`);
const sameData = (a, b) => {
  for (const [tab, width] of Object.entries(COLUMNS)) {
    const rows = tabs => tabs[tab].slice(1).map(r => JSON.stringify(Array.from({length: width}, (_, i) => r[i] ?? ''))).sort();
    assert.deepEqual(rows(a), rows(b), tab);
  }
};

googleTest('names: review, preview, save, the same save again, and undo', async () => {
  await hook('reset', {tabs: NAME_TABS});
  const before = await contents();
  const review = await names('reviewNames');
  assert.deepEqual(Object.keys(review), ['status', 'version', 'names', 'likely', 'checks', 'lastChange']);
  assert.deepEqual(review.names, [
    {name: 'Ann', shifts: 3, requestDays: 2, months: [{month: 'March', year: 2026, shifts: 1}, {month: 'March', year: 2027, shifts: 1}, {month: 'April', year: 2027, shifts: 1}], alsoWrittenAs: [], listed: false},
    {name: 'Ann A', shifts: 1, requestDays: 1, months: [{month: 'March', year: 2027, shifts: 1}], alsoWrittenAs: ['Anna'], listed: true},
    {name: 'Ben B', shifts: 1, requestDays: 1, months: [{month: 'April', year: 2027, shifts: 1}], alsoWrittenAs: ['Benny'], listed: true}]);
  assert.deepEqual(review.likely, [{names: ['Ann', 'Ann A'], keep: 'Ann A', why: ['Ann is just the first name of Ann A.', 'They never worked on the same day.']}]);
  assert.deepEqual(review.checks, [{month: 'April', year: 2027, day: 6, message: 'Apr 6, 2027, Harbor: Ben B has no shift time.'}]);
  assert.equal(review.lastChange, null);

  const request = {...merge, version: review.version};
  assert.deepEqual(await names('previewNames', request), {status: 'success', changes: [{from: 'Ann', to: 'Ann A', shifts: 3, requestDays: 2, months: ['March 2026', 'March 2027', 'April 2027']}], warnings: [], problems: [], canSave: true});
  assert.equal((await names('undoNames')).code, 'NO_BACKUP');
  const refused = [await names('saveNames', {...request, version: 'old'}), await names('saveNames', {...request, merges: [{from: 'Ann', to: ''}]}), await names('previewNames', {...request, version: 'old'})];
  assert.deepEqual(refused.map(r => r.code), ['CHANGED', 'INVALID', 'CHANGED']);
  assert.equal(refused[0].message, 'The schedule changed while this page was open. Please look again.');
  assert.deepEqual(await contents(), before);

  const counts = {status: 'success', shifts: 3, requestDays: 2, different: 1};
  assert.deepEqual(await names('saveNames', request), counts);
  const after = await contents();
  assert.deepEqual(after[SCHEDULE].slice(1).map(r => r.slice(0, 7)), NAME_TABS[SCHEDULE].slice(1).map(r => Object.assign([...r], {4: r[4] === 'Ann' ? 'Ann A' : r[4]})));
  assert.deepEqual(after.Requests.slice(1).map(r => r.slice(0, 5)), [['Ann A', 'July', 4, 'second', 2027], ['Ann A', 'July', 5, 'third', 2027], ['Ben B', 'July', 6, 'fourth', '']]);
  assert.deepEqual(after.Starters.slice(1), [['Ann A', 'Anna, Ann', ''], ['Ben B', 'Benny', 'Ann A']]);
  assert.deepEqual([after[NOTES], JSON.parse(after.Backups[1][5])[0][4]], [before[NOTES], 'Ann A']);

  assert.deepEqual(await names('saveNames', request), {...counts, unchanged: true}, 'the browser sent it twice');
  assert.deepEqual(await contents(), after);
  const second = await names('reviewNames');
  assert.deepEqual([second.likely, second.lastChange.summary], [[], ['Ann became Ann A (3 shifts, 2 days off).', 'Ben B and Ann A are different people.']]);
  assert.match(second.lastChange.savedAt, /^\d{4}-\d\d-\d\d \d\d:\d\d$/);
  assert.equal((await names('saveNames', {...request, merges: [{from: 'Ben B', to: 'New N'}]})).code, 'CHANGED');

  assert.deepEqual(await names('undoNames'), {status: 'success', restored: 5, skipped: 0});
  const undone = await contents();
  sameData(undone, before);
  assert.equal(JSON.parse(undone.Backups[1][5])[0][4], 'Ann');
  assert.equal((await names('undoNames')).code, 'NO_BACKUP');
});

googleTest('names: a save or an undo that breaks partway', async () => {
  await hook('reset', {tabs: NAME_TABS});
  const save = {action: 'saveNames', password: PASSWORD, ...merge, version: await version()};
  const undoIt = {action: 'undoNames', password: PASSWORD};
  const allUndone = report => report.forEach(run => assert.deepEqual([run.code, run.unchanged], ['SERVER', true], JSON.stringify(run)));
  allUndone(await hook('breakEachWrite', {request: save, writes: [1, 2, 3, 4, 5]}));
  // Write 1 only keeps what Undo needs, so failing there leaves the names as they were.
  const [first, ...broken] = await hook('breakForGood', {request: save, undo: undoIt, tabs: NAME_TABS, writes: [1, 2, 3, 4, 5], columns: COLUMNS});
  assert.deepEqual([first.code, first.monthUnchanged], ['SERVER', true]);
  assert.equal(broken.length, 4);
  for (const result of broken) {
    assert.deepEqual([result.code, result.undo, result.undone], ['PARTIAL', 'success', true], JSON.stringify(result));
    assert.match(result.message, /Press Undo/);
  }
  await hook('reset', {tabs: NAME_TABS});
  assert.equal((await names('saveNames', save)).status, 'success');
  allUndone(await hook('breakEachWrite', {request: undoIt, writes: [1, 2, 3, 4, 5]}));
  assert.equal((await names('undoNames')).restored, 5);
});

googleTest('names: uploads and Scheduler saves after a change', async () => {
  await hook('reset', {tabs: NAME_TABS});
  // Undoing an upload does not bring the old spelling back
  assert.equal((await names('saveNames', {...merge, version: await version()})).status, 'success');
  assert.equal((await post(undo)).restored, 1);
  assert.deepEqual(whoWorks(await contents()), ['April 5 Ann A', 'April 6 Ben B', 'March 7 Ann A', 'March 1 Ann A']);
  // and what came back from the backup is still known to be an old Ann.
  assert.deepEqual(await names('undoNames'), {status: 'success', restored: 5, skipped: 0});
  assert.deepEqual(whoWorks(await contents()), ['April 5 Ann', 'April 6 Ben B', 'March 7 Ann', 'March 1 Ann']);

  // A later upload replaces March 2027, and the Scheduler saves April with the very same shift
  await hook('reset', {tabs: NAME_TABS});
  assert.equal((await names('saveNames', {...merge, version: await version()})).status, 'success');
  assert.equal((await publish({1: {links: 'Ann 7-3'}})).saved, 62, 'the upload now reads Ann as Ann A');
  await getJson({action: 'clearMonth', month: 'April', year: 2027});
  await getJson({action: 'appendEntries', month: 'April', year: 2027, entries: JSON.stringify([{date: 'Apr 5', course: 'Links', slot: 'Early', name: 'Ann A', shift: '7-3'}])});
  assert.deepEqual(await names('undoNames'), {status: 'success', restored: 3, skipped: 2});
  const rows = (await contents())[SCHEDULE].slice(1);
  assert.deepEqual(rows.filter(r => r[4] === 'Ann').map(r => r.slice(0, 7)), [shiftRow(7, 'March', 'Links', 'Early', 'Ann', '8:30-5', 2026)]);
  assert.equal(rows.filter(r => r[4] === 'Ann A' && r[6] === 2027).length, 32, 'the newer rows keep the name');
});

googleTest('names: a first change and its undo, before there is a Starters tab', async () => {
  const {Starters, ...tabs} = NAME_TABS;
  await hook('reset', {tabs});
  assert.equal((await names('saveNames', {...merge, version: await version()})).shifts, 3);
  const saved = (await contents()).Starters;
  assert.ok(saved.some(r => r[0] === 'Ann A' && r[1] === 'Ann') && !saved.some(r => r[0] === 'Ann'));
  assert.deepEqual(await names('undoNames'), {status: 'success', restored: 5, skipped: 0});
  const undone = (await contents()).Starters;
  assert.ok(undone.some(r => r[0] === 'Ann A' && r[1] === '') && undone.some(r => r[0] === 'Ann'));
});

googleTest('names: the same rules for the password and the lock', async () => {
  await hook('reset', {tabs: NAME_TABS});
  const actions = ['reviewNames', 'previewNames', 'saveNames', 'undoNames'];
  for (const action of actions) assert.equal((await post({action, password: 'wrong', ...merge})).code, 'BAD_PASSWORD');
  assert.equal(JSON.parse((await getJson({action: 'reviewNames', password: PASSWORD})).text).message, 'Unknown action');
  const held = hook('holdLock', {ms: 9000});
  while (!(await hook('isHeld'))) await new Promise(done => setTimeout(done, 200));
  assert.deepEqual((await Promise.all([names('saveNames', merge), names('undoNames')])).map(r => r.code), ['BUSY', 'BUSY']);
  await held;
});

googleTest('years in a column formatted as dates', async () => {
  await hook('reset', {tabs: NAME_TABS});
  const [, changed] = await hook('formatAsDates', {tab: 'Requests', column: 5});
  assert.match(String(changed[4]), /^1905-/, 'this is what Sheets does to a year');
  await hook('formatAsDates', {tab: SCHEDULE, column: 7});
  const days = async () => JSON.parse((await getJson({action: 'getRequests', month: 'July', year: 2027})).text).requests;
  assert.deepEqual(await days(), {Ann: [4, 5], 'Ann A': [4], 'Ben B': [6]});
  await getJson({action: 'submitRequest', name: 'Ann', month: 'July', days: '4,8', year: 2027});
  assert.deepEqual((await contents()).Requests.filter(r => r[0] === 'Ann').map(r => [r[2], r[4]]), [[4, 2027], [8, 2027]]);
  assert.deepEqual(await days(), {'Ann A': [4], 'Ben B': [6], Ann: [4, 8]});
  const year = JSON.parse((await getJson({action: 'getYear', year: 2027})).text).entries;
  assert.deepEqual([year.length, year[0]], [4, {date: 'Mar 1', month: 'March', year: 2027, course: 'Links', slot: 'Early', name: 'Ann', shift: '7-3'}]);

  // Scheduler saves keep the years of the other months, however often they run
  for (let i = 0; i < 2; i++) await getJson({action: 'clearMonth', month: 'May', year: 2027});
  assert.equal(JSON.parse((await getJson({action: 'getYear', year: 2027})).text).entries.length, 4);

  const sentAt = async () => (await contents()).Requests.filter(r => r[0].startsWith('Ann')).map(r => r[3]);
  assert.match((await sentAt()).pop(), /T/, 'Sheets keeps the time of a request as a date');
  const review = await names('reviewNames');
  assert.deepEqual(review.checks.map(c => c.day), [6], 'every year can be read');
  assert.deepEqual(await names('saveNames', {...merge, version: review.version}), {status: 'success', shifts: 3, requestDays: 2, different: 1});
  const saved = await contents();
  assert.deepEqual(saved.Requests.slice(1).map(r => [r[0], r[2], r[4]]), [['Ann A', 4, 2027], ['Ben B', 6, ''], ['Ann A', 8, 2027]]);
  assert.deepEqual(saved[SCHEDULE].slice(1).map(r => r[6]), [2027, 2027, 2027, 2027, 2026]);
  assert.match((await sentAt()).pop(), /^\d+\/\d+\/\d{4}, \d+:\d\d:\d\d\s[AP]M$/, 'the time people see is kept');
  assert.equal((await names('undoNames')).restored, 5);
  assert.deepEqual(await days(), {'Ann A': [4], 'Ben B': [6], Ann: [8, 4]});
});

googleTest('names: a real merge changes 39 of the 1,363 real shifts', async () => {
  await hook('reset', {tabs: realTabs()});
  const review = await names('reviewNames');
  assert.equal(review.names.reduce((sum, n) => sum + n.shifts, 0), 1363);
  assert.equal(review.likely.length, 7);
  const pick = review.likely.map(l => ({from: l.names[0], to: l.keep})).find(m => review.names.find(n => n.name === m.from).shifts === 39);
  const before = await contents();
  const year = JSON.parse((await getJson({action: 'getYear', year: 2026})).text).entries;
  assert.equal(year.length, 1263);
  assert.deepEqual(await names('saveNames', {merges: [pick], different: [], version: review.version}), {status: 'success', shifts: 39, requestDays: 0, different: 0});
  const after = await contents();
  const changed = after[SCHEDULE].slice(1).filter((r, i) => JSON.stringify(r.slice(0, 7)) !== JSON.stringify(before[SCHEDULE][i + 1]));
  assert.deepEqual([changed.length, changed.every(r => r[4] === pick.to), after[SCHEDULE].length], [39, true, 1364]);
  assert.deepEqual([after[NOTES], after.Requests], [before[NOTES], before.Requests]);
  assert.deepEqual(await names('undoNames'), {status: 'success', restored: 39, skipped: 0});
  assert.deepEqual((await contents())[SCHEDULE].map(r => r.slice(0, 7)), before[SCHEDULE]);
}, fixtures);

googleTest('shifts typed by hand and repeated requests are answered as in the live script', async () => {
  // Sheets turns most of these into dates, numbers or errors. The page shows them as the Sheet does.
  const texts = ['7-3', '9', 'TRUE', '=1+1', '11:00', '=1/0', 'S:8-4', '8:30-5', ''];
  const rows = texts.map((text, i) => shiftRow(i + 1, 'March', 'Links', 'Early', 'Ann A', '7-3', 2027));
  const typed = texts.map((text, i) => ({tab: SCHEDULE, row: i + 2, column: 6, text}));
  const submit = (name, days, year = '2027') => ({action: 'submitRequest', name, month: 'July', days, year});
  const requests = [{action: 'getSchedule', month: 'March', year: '2027'}, {action: 'getSchedule', month: 'March'},
    submit('Ann A', '1,2,3'), submit('Ben B', '2'), submit('Ann A', '3,4,4'), submit('Cal C', '5'), submit('Ann A', '9', ''), submit('Ben B', ''), submit('Ann A', '1,2,3,4,5,6,7,8,9,10'), {action: 'getRequests', month: 'July', year: '2027'}, submit('Ann A', ''), {action: 'getRequests', month: 'July'}];
  const report = await hook('compareWithLive', {tabs: {...NAME_TABS, [SCHEDULE]: [HEADERS[SCHEDULE], ...rows]}, typed, requests});
  assert.deepEqual(report.filter(r => !r.same), []);
}, fixtures);

googleTest('an answer makes no more trips to the Sheet than it needs', async () => {
  await hook('reset', {tabs: NAME_TABS});
  const submit = days => ({action: 'submitRequest', name: 'Ann A', month: 'July', days, year: '2027'});
  const requests = [{action: 'getSchedule', month: 'March', year: '2027'}, {action: 'getYear', year: '2027'}, {action: 'getRoster'}, submit('1,2,3,4,5,6,7,8'), submit(''), upload('previewUpload', file())];
  const [month, year, roster, asked, cleared, preview] = await hook('countTrips', {requests});
  const once = tab => ({['open ' + tab]: 1, getDataRange: 1, getValues: 1});
  assert.deepEqual([month, year, roster], [once(SCHEDULE), once(SCHEDULE), once('Starters')]);
  assert.deepEqual(asked, {...once('Requests'), setNumberFormat: 1, setValues: 1, deleteRows: 1});
  assert.deepEqual(cleared, {...once('Requests'), deleteRows: 1});
  assert.deepEqual(preview, {['open ' + SCHEDULE]: 1, ['open ' + NOTES]: 1, 'open Starters': 1, getDataRange: 3, getValues: 3}, 'a preview has no use for the backups');
});

// ---------- Edit Schedule ----------

// A month the way the page reads it
async function readMonth(month = 'March', year = 2027, key) {
  const [schedule, notes] = await Promise.all(['getSchedule', 'getCourseNotes'].map(action => post({action, month, year, key})));
  return {
    shifts: schedule.entries.map(e => ({day: Number(e.date.split(' ')[1]), course: e.course, slot: e.slot, name: e.name, shift: e.shift})),
    notes: notes.notes.map(n => ({day: n.day, course: n.course, note: n.note}))
  };
}
const shift = (day, course, slot, name, time) => ({day, course, slot, name, shift: time});
const MARCH = {shifts: [shift(1, 'Links', 'Early', 'Old Person', '7-3'), shift(1, 'Links', 'Late', 'Ben B', '9-6')], notes: [{day: 1, course: 'Links', note: 'Old note'}]};
const EDIT = {shifts: [shift(1, 'Links', 'Late', 'Ben B', '9-6'), shift(1, 'Links', 'Early', 'Pat S', '7-3'), shift(31, 'Harbor', 'Early', 'Ann A', '8:30-5')], notes: [{day: 31, course: 'Harbor', note: '=1+1'}]};
const saveEdit = (base, next, newStarters) => ({action: 'saveMonth', year: 2027, month: 'March', base, ...next, newStarters});
const undoEdit = base => ({action: 'undoMonth', year: 2027, month: 'March', base});
const sorted = month => ({shifts: month.shifts.map(s => JSON.stringify(s)).sort(), notes: month.notes.map(n => JSON.stringify(n)).sort()});

googleTest('Edit Schedule: a month is saved once, never over newer changes, and can be undone', async () => {
  await hook('reset', {tabs: TABS});
  const before = await contents();
  assert.deepEqual(sorted(await readMonth()), sorted(MARCH));
  assert.equal((await post(undoEdit(MARCH))).code, 'NO_BACKUP');

  const save = saveEdit(MARCH, EDIT, ['Pat S', 'benny']);
  const twice = await Promise.all([post(save), post(save)]);
  const first = twice.find(r => r.status === 'success' && !r.unchanged), second = twice.find(r => r !== first);
  assert.deepEqual(first, {status: 'success', month: 'March', year: 2027, saved: 3, notesSaved: 1});
  assert.ok(second.unchanged || second.code === 'BUSY', JSON.stringify(second));
  assert.deepEqual(await post(save), {...first, unchanged: true});

  const after = await contents();
  assert.deepEqual(sorted(await readMonth()), sorted(EDIT));
  assert.deepEqual(after.Starters.map(r => r[0]), ['Name', 'Ann A', 'Ben B', 'Cal C', 'Pat S']);
  assert.deepEqual(after.Backups.slice(1).map(r => [r[1], r[2], r[3], r[4], r[7]]), [['March', 2027, 2, 1, 'Edit Schedule']]);
  assert.deepEqual([others(after[SCHEDULE], 1, 6), others(after[NOTES], 0, 4), after.Requests], [others(before[SCHEDULE], 1, 6), others(before[NOTES], 0, 4), before.Requests]);

  // An old page, a row that can't be right, and a list that is missing all change nothing.
  const LATER = {shifts: EDIT.shifts.slice(1), notes: []};
  const {notes, ...noNotes} = saveEdit(EDIT, LATER);
  const wrong = await Promise.all([saveEdit(MARCH, LATER), saveEdit(EDIT, {...LATER, shifts: [shift(32, 'Links', 'Early', 'Ann A', '7-3')]}), noNotes, undoEdit(undefined)].map(post));
  assert.deepEqual(wrong.map(r => r.code), ['CHANGED', 'INVALID', 'INVALID', 'INVALID']);
  for (const reply of wrong.slice(0, 3)) assert.match(reply.message, /^Nothing was saved/);
  assert.deepEqual(await contents(), after);

  // Undo goes back one save. Pressed on the page that made the first save, it must not undo the second one.
  assert.equal((await post(saveEdit(EDIT, LATER))).status, 'success');
  assert.equal((await post(undoEdit(EDIT))).code, 'CHANGED');
  assert.deepEqual(sorted(await readMonth()), sorted(LATER));
  for (let i = 0; i < 2; i++) assert.deepEqual(await post(undoEdit(LATER)), {status: 'success', restored: 3, notesRestored: 1});
  assert.deepEqual(sorted(await readMonth()), sorted(EDIT));
});

googleTest('Edit Schedule and uploads each keep their own Undo', async () => {
  await hook('reset', {tabs: TABS, typed: [{tab: SCHEDULE, row: 4, column: 6, text: '9-6'}, {tab: NOTES, row: 2, column: 4, text: '10-2'}]});
  // Sheets turned the shift and the note typed by hand into dates. What the page reads is still a good base.
  const {[SCHEDULE]: shiftCells, [NOTES]: noteCells} = await contents();
  assert.match(shiftCells[3][5] + ' ' + noteCells[1][3], /^20\d\d-09-0\S+ 20\d\d-10-0/);
  const typed = await readMonth();
  assert.equal(typed.notes[0].note, '10-2');
  const edited = {...typed, notes: EDIT.notes};
  assert.equal((await post(saveEdit(typed, edited))).status, 'success');
  assert.deepEqual(sorted(await readMonth()), sorted(edited));

  assert.equal((await publish({})).status, 'success');
  const published = await readMonth();
  assert.equal((await post(undoEdit(published))).code, 'NO_BACKUP', 'the last change was an upload');
  const second = {shifts: published.shifts.slice(1), notes: published.notes}, third = {shifts: published.shifts.slice(2), notes: EDIT.notes};
  for (const [base, next] of [[published, second], [second, third]]) assert.equal((await post(saveEdit(base, next))).status, 'success');
  assert.deepEqual((await contents()).Backups.slice(1).map(r => r[7]), ['Upload', 'Edit Schedule']);
  assert.equal((await post(undoEdit(third))).status, 'success');
  assert.deepEqual(sorted(await readMonth()), sorted(second));
  assert.equal((await post(undo)).status, 'success');
  assert.deepEqual(sorted(await readMonth()), sorted(edited));
});

googleTest('Edit Schedule: a month with two notes in one place and rows the site cannot show', async () => {
  // The page is never given the row without a name. It shows the two notes as one, but sends back what it was given.
  const tabs = {...TABS,
    [SCHEDULE]: [...TABS[SCHEDULE], shiftRow(2, 'March', 'Harbor', 'Early', '', '7-3', 2027)],
    [NOTES]: [...TABS[NOTES], ['March', 1, 'Links', 'Second note', 2027]]};
  await hook('reset', {tabs});
  const before = await contents(), base = await readMonth();
  assert.deepEqual([base.shifts.length, base.notes.map(n => n.note)], [2, ['Old note', 'Second note']]);
  const added = {...base, shifts: [...base.shifts, shift(2, 'Harbor', 'Early', 'Ann A', '7-3')]};
  const joined = {...added, notes: [{day: 1, course: 'Links', note: 'Old note; Second note'}]};
  for (const next of [added, joined]) {
    assert.equal((await post(saveEdit(base, next))).status, 'success');
    assert.deepEqual(sorted(await readMonth()), sorted(next));
    assert.equal((await post(undoEdit(next))).status, 'success');
    const after = await contents();
    for (const tab of [SCHEDULE, NOTES]) assert.deepEqual(after[tab].map(r => JSON.stringify(r)).sort(), before[tab].map(r => JSON.stringify(r)).sort());
  }

  // Someone typed a whole date as the day of Ben's shift, which gives the page a day in the millions.
  await hook('reset', {tabs, typed: [{tab: SCHEDULE, row: 4, column: 1, text: '1/5/2027'}]});
  const typed = await readMonth();
  assert.ok(typed.shifts.some(s => s.name === 'Ben B' && s.day > 31));
  assert.equal((await post(saveEdit(typed, {...typed, shifts: typed.shifts.filter(s => s.name !== 'Old Person')}))).status, 'success');
  const saved = (await contents())[SCHEDULE].filter(r => r[1] === 'March' && r[6] === 2027);
  assert.deepEqual(saved.map(r => [r[0], r[4]]), [['1/5/2027', 'Ben B'], [2, '']]);
});

googleTest('Edit Schedule: a save that breaks partway changes nothing, or can be sent again or undone', async () => {
  const save = saveEdit(MARCH, EDIT, ['Pat S']);
  await hook('reset', {tabs: without('Starters')});
  for (const run of await hook('breakEachWrite', {request: save, writes: [1, 2, 3, 4]})) {
    assert.deepEqual([run.code, run.unchanged], ['SERVER', true], JSON.stringify(run));
  }
  // What the Sheet holds once the save stops after its second write: the new shifts with the old note
  const mixture = {shifts: EDIT.shifts, notes: MARCH.notes}, empty = {shifts: [], notes: []};
  const requests = {save, undo: undoEdit(EDIT), oldPage: undoEdit(MARCH), other: saveEdit(empty, MARCH), onMixture: saveEdit(mixture, empty), undoEmpty: undoEdit(empty), publish: upload('publishUpload', file({1: {notes: 'New'}}), {tab: 'March'}), undoUpload: undo};
  const step = (request, write = 0, forGood = true) => ({request, write, forGood});
  const runs = [
    [step('save', 2), step('undo')],
    [step('save', 2), step('other'), step('save', 1), step('save'), step('oldPage'), step('undo')],
    [step('save', 2), step('onMixture'), step('undoEmpty')],
    [step('save', 2), step('undo', 1), step('undo'), step('save'), step('oldPage'), step('undo')],
    [step('save'), step('undo', 1), step('undo')],
    [step('save', 2), step('publish'), step('undoUpload')],
    [step('publish', 2), step('save'), step('undo')],
    [step('publish', 2), step('undo')]
  ];
  // In two requests, because one with all of them can take longer than we wait for an answer. It would then still be
  // changing the Sheet during the next test.
  const got = [];
  for (const part of [runs.slice(0, 4), runs.slice(4)]) got.push(...await hook('runSteps', {tabs: TABS, requests, runs: part}));
  assert.deepEqual(got, [
    {replies: ['PARTIAL', 'success'], restored: 2, asBefore: true},
    {replies: ['PARTIAL', 'CHANGED', 'PARTIAL', 'success', 'CHANGED', 'success'], restored: 2, asBefore: true},
    {replies: ['PARTIAL', 'success', 'success'], restored: 2, asBefore: true},
    {replies: ['PARTIAL', 'PARTIAL', 'success', 'success', 'CHANGED', 'success'], restored: 2, asBefore: true},
    {replies: ['success', 'PARTIAL', 'success'], restored: 2, asBefore: true},
    {replies: ['PARTIAL', 'success', 'success'], restored: 2, asBefore: true},
    {replies: ['PARTIAL', 'success', 'success'], restored: 2, asBefore: true},
    {replies: ['PARTIAL', 'success'], restored: 2, asBefore: true}
  ]);
  await hook('reset', {tabs: TABS});
});

googleTest('days off: two people saving at once keep each other\'s, and nothing is half saved', async () => {
  await hook('reset', {tabs: TABS});
  const before = await contents();
  const save = (...changes) => ({action: 'saveDaysOff', changes: changes.map(([name, add, remove, month = 'March']) => ({year: 2027, month, name, add, remove}))});
  const days = async month => JSON.parse((await getJson({action: 'getRequests', year: 2027, ...(month && {month})})).text);
  assert.deepEqual(await days(), {status: 'success', requests: {March: {'Ann A': [4], 'Ben B': [4]}}});

  // Google can make one wait longer than the test project allows. The page sends it again then.
  const send = async request => {
    for (let i = 0; i < 5; i++) { const reply = await post(request); if (reply.code !== 'BUSY') return reply; }
  };
  const both = [save(['Ann A', [5, 6], []]), save(['Ann A', [20], [4]], ['Ben B', [1], [4], 'March'], ['Cal C', [30], [], 'June'])];
  assert.deepEqual(await Promise.all(both.map(send)), [{status: 'success'}, {status: 'success'}]);
  const after = await contents();
  const requests = (await days()).requests;
  assert.deepEqual([requests.March['Ann A'].sort((a, b) => a - b), requests.March['Ben B'], requests.June], [[5, 6, 20], [1], {'Cal C': [30]}]);
  assert.deepEqual((await days('June')).requests, requests.June);
  assert.deepEqual(after.Requests.slice(1).map(r => r[4]), Array(5).fill(2027));
  assert.deepEqual([after[SCHEDULE], after[NOTES], after.Starters], [before[SCHEDULE], before[NOTES], before.Starters]);

  const refused = await Promise.all([both[1], save(['Ann A', [7], []], ['Nobody', [7], []]), save(['Ann A', [32], []])].map(send));
  assert.deepEqual(refused.map(r => r.code || r.status), ['success', 'INVALID', 'INVALID']);
  assert.deepEqual(await contents(), after);

  // A write that fails is put back. If that fails too, sending it again finishes it.
  const step = (write, forGood) => ({request: 'save', write, forGood});
  const [once, twice] = await hook('runSteps', {tabs: TABS, requests: {save: both[1]}, runs: [[step(1, false)], [step(1, true), step(0)]]});
  assert.deepEqual([once.replies, twice.replies], [['SERVER'], ['PARTIAL', 'success']]);
  assert.deepEqual((await days()).requests, {March: {'Ann A': [20], 'Ben B': [1]}, June: {'Cal C': [30]}});
});

googleTest('text from a request is stored exactly as typed, whichever way it is saved', async () => {
  // Left alone, Sheets runs the first as a formula and turns the others into a date, a number and so on.
  const texts = ['=1+1', '10-2', '+5', 'TRUE', '007', '11:00', "'tis", 'Opens late'];
  const old = params => getJson({month: 'March', year: 2027, ...params}).then(reply => assert.equal(JSON.parse(reply.text).status, 'success'));
  const kept = async (tab, column, when) => assert.deepEqual((await contents())[tab].slice(1).map(r => r[column]), texts, when);
  const empty = {shifts: [], notes: []};
  await hook('reset', {tabs: {[SCHEDULE]: [HEADERS[SCHEDULE]], [NOTES]: [HEADERS[NOTES]], Requests: [HEADERS.Requests], Starters: TABS.Starters}});

  for (const [i, note] of texts.entries()) await old({action: 'saveCourseNote', day: i + 1, course: 'Links', note});
  await kept(NOTES, 3, 'saveCourseNote');
  for (const [i, name] of texts.entries()) await old({action: 'submitRequest', name, days: i + 1});
  await kept('Requests', 0, 'submitRequest');
  await old({action: 'submitRequest', name: '=1+1', days: 1});
  assert.equal((await contents()).Requests.length - 1, texts.length, 'the same name is found again');
  await old({action: 'appendEntries', entries: JSON.stringify(texts.map((name, i) => ({date: 'Mar ' + (i + 1), course: 'Links', slot: 'Early', name, shift: '7-3'})))});
  await kept(SCHEDULE, 4, 'appendEntries');
  await old({action: 'clearMonth', month: 'April'});
  await kept(SCHEDULE, 4, 'clearMonth, which writes the other months again');

  const march = await readMonth();
  assert.equal((await post(saveEdit(march, empty))).status, 'success');
  assert.equal((await post(saveEdit(empty, march))).status, 'success');
  await kept(SCHEDULE, 4, 'saveMonth');
  await kept(NOTES, 3, 'saveMonth');
});

googleTest('signing in: keys, roles and the switch', async () => {
  const PASSWORDS = {starter: 'made up for starters', scheduler: 'made up for the scheduler \u00e9'};
  const set = (name, value) => hook('setProperty', {name, value});
  const get = async params => (await getJson(params)).text;
  const code = async body => { const reply = await post(body); return reply.code || reply.status; };
  const enter = password => post({action: 'signIn', password});
  await hook('reset', {tabs: TABS});
  assert.equal(await code({action: 'signIn', password: ''}), 'NO_PASSWORD_SET');
  await set('STARTER_PASSWORD', PASSWORDS.starter);
  await set('SCHEDULER_PASSWORD', PASSWORDS.scheduler);

  // Two people signing in first at the same moment must end up with the same secret.
  const [starter, scheduler] = await Promise.all([enter(PASSWORDS.starter), enter(' ' + PASSWORDS.scheduler + ' ')]);
  const tools = await enter(PASSWORD);
  assert.deepEqual([starter, scheduler, tools].map(r => [r.status, r.role]), [['success', 'starter'], ['success', 'scheduler'], ['success', 'tools']]);
  for (const password of ['', undefined, PASSWORDS.starter.toUpperCase()]) assert.equal((await enter(password)).code, 'BAD_PASSWORD');
  assert.equal(JSON.parse(await get({action: 'signIn', password: PASSWORDS.starter})).message, 'Unknown action');

  // While the switch is off, everything works as before, with any key or none, and a POST answers like a GET.
  const reads = [{action: 'getSchedule', month: 'March', year: 2027}, {action: 'getYear', year: 2027}, {action: 'getCourseNotes', month: 'March', year: 2027}, {action: 'getRequests', year: 2027}, {action: 'getRoster'}];
  const open = await Promise.all(reads.map(get));
  for (const text of open) assert.equal(JSON.parse(text).status, 'success');
  const posted = key => Promise.all(reads.map(async read => JSON.stringify(await post({...read, key}))));
  assert.deepEqual(await posted(undefined), open);
  assert.deepEqual(await posted('not a key'), open);

  // Uploads and names take the tools key or the password, whether the switch is on or off.
  const {password, ...preview} = upload('previewUpload', file({})), old = {};
  for (const role of ['scheduler', 'tools']) old[role] = await hook('makeKey', {role, expires: Date.now() - 1000});
  const checkTools = async () => {
    const all = (bodies, expected) => Promise.all(bodies.map(async body => assert.equal(await code(body), expected)));
    await all([{...preview, key: tools.key}, {action: 'reviewNames', key: tools.key}, {...preview, key: tools.key, password: 'wrong'}, {...preview, password}, {...preview, password, key: starter.key}], 'success');
    await all([starter, scheduler].map(({key}) => ({...preview, key})), 'NOT_ALLOWED');
    // More of these than wrong passwords are allowed, and the password still works after them.
    await all([old.tools, old.tools, old.tools, '', null, 'not a key'].map(key => ({...preview, key})), 'SIGN_IN');
    assert.equal(await code({...preview, password}), 'success');
  };
  await checkTools();

  await set('REQUIRE_SIGN_IN', 'yes');
  const before = await contents();
  const writes = [saveEdit(MARCH, EDIT), undoEdit(EDIT)];
  const oldPage = [{action: 'clearMonth', month: 'March', year: 2027}, {action: 'appendEntries', month: 'March', year: 2027, entries: [{date: 'Mar 9', course: 'Links', slot: 'Early', name: 'Ann A', shift: '7-3'}]}, {action: 'saveCourseNote', month: 'March', day: 9, course: 'Links', note: 'x', year: 2027}, {action: 'submitRequest', name: 'Cal C', month: 'May', days: '1,2', year: 2027}];
  const dayOff = {action: 'saveDaysOff', changes: [{year: 2027, month: 'March', name: 'Ann A', add: [9], remove: []}]};
  const signedOut = async body => assert.equal(await code(body), 'SIGN_IN', JSON.stringify(body));
  const [role, expires, sign] = starter.key.split('.');
  const made = ['scheduler.' + expires + '.' + sign, role + '.' + (Number(expires) + 1) + '.' + sign, role + '.' + expires + '.', 'constructor.' + expires + '.' + sign, old.scheduler, 5, {}];
  await Promise.all([...reads, ...writes, ...oldPage, dayOff].map(signedOut));
  // Only the page from before signing in saves these ways, so no key helps.
  for (const {key} of [starter, scheduler]) await Promise.all(oldPage.map(body => signedOut({...body, key})));
  for (const body of [reads[0], writes[0]]) await Promise.all(made.map(key => signedOut({...body, key})));
  for (const params of [reads[0], {...reads[0], key: starter.key}, {...oldPage[0], key: scheduler.key}, {action: 'getRoster', callback: 'cb'}]) assert.match(await get(params), /"code":"SIGN_IN"/);
  for (const write of writes) assert.equal(await code({...write, key: starter.key}), 'NOT_ALLOWED');
  assert.deepEqual(await contents(), before, 'nothing that was refused changed the Sheet');

  assert.deepEqual(await posted(starter.key), open);
  assert.deepEqual(await posted(scheduler.key), open);
  assert.equal(await code({...dayOff, key: starter.key}), 'success');
  for (const [body, month, {key}] of [[writes[0], EDIT, scheduler], [writes[1], MARCH, tools]]) {
    assert.equal(await code({...body, key}), 'success', body.action);
    assert.deepEqual(sorted(await readMonth('March', 2027, scheduler.key)), sorted(month));
  }
  await checkTools();

  // Keys last 60 days and 12 hours, and end with the password they were made with.
  const hours = key => Math.round((Number(key.split('.')[1]) - Date.now()) / 36e5);
  assert.deepEqual([starter, scheduler, tools].map(r => hours(r.key)), [60 * 24, 12, 12]);
  await set('STARTER_PASSWORD', 'a new one');
  await signedOut({...reads[0], key: starter.key});
  assert.equal(await code({...reads[0], key: scheduler.key}), 'success');
  await set('SCHEDULER_PASSWORD', 'a new one');
  assert.equal((await enter('a new one')).role, 'scheduler', 'of two roles with the same password, the higher one');

  // Too many wrong passwords stop signing in for a while, but not uploads.
  await hook('setTries', {counter: 'wrongSignIns', count: 19});
  assert.equal((await enter('wrong')).code, 'BAD_PASSWORD');
  assert.equal((await enter('a new one')).code, 'TOO_MANY_TRIES');
  assert.equal(await code(upload('previewUpload', file({}))), 'success');
  await hook('reset', {tabs: TABS});
});

googleTest('the real December and January workbooks, start to finish', async () => {
  const fileBase64 = fs.readFileSync(path.join(fixtures, 'workbook.xlsx')).toString('base64');
  await hook('reset', {tabs: realTabs('January 2027')});
  const december = await post(upload('previewUpload', fileBase64, {tab: 'December', answers: {names: knownNames()}}));
  assert.deepEqual([december.currentCount, december.newCount, december.changes.length, december.canPublish], [104, 104, 5, true]);
  assert.ok(december.changes.every(c => / the note .* is removed\.$/.test(c)), 'only the notes that the site has on both courses because their color was ignored');
  const january = await post(upload('previewUpload', fileBase64));
  assert.deepEqual([january.tab, january.year, january.currentCount, january.newCount, january.changes, january.tabs.length], ['January', 2027, 0, 100, [], 5]);

  const answers = {names: Object.fromEntries(january.unknownNames.map(u => [u.name, knownNames()[u.name] || {newStarter: true}]))};
  assert.deepEqual(await post(upload('publishUpload', fileBase64, {tab: 'January', answers})), {status: 'success', month: 'January', year: 2027, saved: 100, notesSaved: 17, replaced: 0});
  const live = name => JSON.parse(fs.readFileSync(path.join(fixtures, 'live', name + '.json'), 'utf8'));
  const sorted = list => list.map(item => JSON.stringify(item)).sort();
  const lower = list => sorted(list).map(text => text.toLowerCase());
  const [schedule, notes, otherMonth] = await Promise.all([{action: 'getSchedule', month: 'January', year: 2027}, {action: 'getCourseNotes'}, {action: 'getSchedule', month: 'October', year: 2026}].map(async p => JSON.parse((await getJson(p)).text)));
  assert.deepEqual(sorted(schedule.entries), sorted(live('January-2027').entries));
  // January's notes that the site has on both courses, though their color says one
  const oneCourse = {3: 'Harbor', 4: 'Links', 23: 'Harbor', 24: 'Links'};
  const corrected = live('notes').notes.filter(n => !(n.month === 'January' && n.year === 2027 && oneCourse[n.day]) || n.course === oneCourse[n.day]);
  assert.deepEqual(lower(notes.notes), lower(corrected));
  assert.deepEqual(otherMonth.entries, live('October-2026').entries);
  assert.deepEqual(await post({...undo, month: 'January'}), {status: 'success', restored: 0, notesRestored: 0});
}, fixtures);
