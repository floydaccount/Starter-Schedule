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
  assert.deepEqual(after.Starters, [['Name', 'Also written as'], ['Ann A', ''], ['Ben B', 'Benny, Bennie'], ['Cal C', ''], ['Zed Z', '']]);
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
