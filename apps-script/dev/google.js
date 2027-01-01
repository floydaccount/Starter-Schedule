// Works with the throwaway Google test project. Never touches the live script.
//   node apps-script/dev/google.js push     copy the backend and the test hooks there and redeploy
//   node apps-script/dev/google.js reset    load the test Sheet with data (real months if they are on this computer)
//   node apps-script/dev/google.js time     time the answers the page asks for (change nothing)
//   node apps-script/dev/google.js sign-in  set the test passwords and ask for a key from now on (sign-in off: stop asking)
//   node apps-script/dev/google.js url      print the test web address
// The project's IDs are in dev/.test-project.json, which Git ignores.
const fs = require('fs');
const os = require('os');
const path = require('path');
const {spawnSync} = require('child_process');
const {fixturesFolder} = require('./local');

const SOURCE = path.join(__dirname, '..');
const PROJECT_FILE = path.join(__dirname, '.test-project.json');
const PASSWORD = require('./config.json').testPassword;

function project() {
  if (!fs.existsSync(PROJECT_FILE)) return null;
  const ids = JSON.parse(fs.readFileSync(PROJECT_FILE, 'utf8'));
  const fixtures = fixturesFolder();
  const live = fixtures && fs.existsSync(path.join(fixtures, 'clasp-project.json')) ? JSON.parse(fs.readFileSync(path.join(fixtures, 'clasp-project.json'), 'utf8')).scriptId : null;
  const own = path.join(SOURCE, '.clasp.json');
  const checkout = fs.existsSync(own) ? JSON.parse(fs.readFileSync(own, 'utf8')).scriptId : null;
  if (!ids.scriptId || ids.scriptId === live || ids.scriptId === checkout) throw new Error('This would change the live script. Stopping.');
  return {...ids, url: `https://script.google.com/macros/s/${ids.deploymentId}/exec`};
}

function replaceOnce(text, from, to) {
  if (text.split(from).length !== 2) throw new Error('Expected exactly one: ' + from);
  return text.replace(from, () => to);
}

async function push() {
  const version = String(Date.now());
  const {scriptId, deploymentId} = project();
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'starter-test-'));
  const write = (name, text) => fs.writeFileSync(path.join(folder, name), text);
  const read = name => fs.readFileSync(path.join(SOURCE, name), 'utf8');

  // The test project may only open its own Sheet, so openById becomes "my own Sheet".
  const ownSheet = text => replaceOnce(text, 'SpreadsheetApp.openById(SHEET_ID)', 'SpreadsheetApp.getActiveSpreadsheet()');
  write('Code.js', replaceOnce(ownSheet(read('Code.js')), 'function doPost(e)', 'function realDoPost(e)'));
  write('Upload.js', replaceOnce(ownSheet(read('Upload.js')), 'LOCK_WAIT_MS = 25000', 'LOCK_WAIT_MS = 1500'));
  write('Xlsx.js', read('Xlsx.js'));
  write('Parser.js', read('Parser.js'));
  write('Names.js', read('Names.js'));
  write('Month.js', read('Month.js'));
  write('DaysOff.js', read('DaysOff.js'));
  write('SignIn.js', read('SignIn.js'));
  write('TestHooks.js', `var TEST_PASSWORD_ = ${JSON.stringify(PASSWORD)};\nvar PUSHED_ = '${version}';\n` + fs.readFileSync(path.join(__dirname, 'TestHooks.js'), 'utf8'));

  const fixtures = fixturesFolder();
  let live = 'return handleAction;';
  if (fixtures) {
    live = ownSheet(fs.readFileSync(path.join(fixtures, 'Code.live-v26.js'), 'utf8')).replace(/var SHEET_ID = '[^']*';/, '') + '\nreturn handleRequest;';
  }
  write('LiveV26.js', `function liveHandleRequest_() {\n${live}\n}\n`);

  const manifest = JSON.parse(read('appsscript.json'));
  manifest.oauthScopes = ['https://www.googleapis.com/auth/spreadsheets.currentonly'];
  write('appsscript.json', JSON.stringify(manifest, null, 2));
  write('.clasp.json', JSON.stringify({scriptId, rootDir: ''}));

  const clasp = (...args) => {
    const run = spawnSync(['clasp', ...args].join(' '), {cwd: folder, encoding: 'utf8', shell: true, timeout: 60000, stdio: ['ignore', 'pipe', 'pipe']});
    if (run.status !== 0) throw new Error('clasp ' + args[0] + ' failed: ' + run.stderr);
  };
  clasp('push', '-f');
  clasp('update-deployment', deploymentId, '-d', 'test');
  fs.rmSync(folder, {recursive: true});

  // For a while after a push, Google answers some requests from the old copy, even after a few new answers.
  // So wait for five good rounds in a row.
  const giveUp = Date.now() + 90000;
  let good = 0;
  while (true) {
    const answers = await Promise.all(Array.from({length: 6}, () => hook('version').catch(() => null)));
    good = answers.every(answer => answer === version) ? good + 1 : 0;
    if (good === 5) return;
    if (Date.now() > giveUp) throw new Error('Google is still serving the old copy. Wait a minute before testing.');
  }
}

async function post(body) {
  const reply = await fetch(project().url, {method: 'POST', headers: {'Content-Type': 'text/plain;charset=utf-8'}, body: JSON.stringify(body), signal: AbortSignal.timeout(90000)});
  const text = await reply.text();
  try {
    return JSON.parse(text);
  } catch (err) {
    throw new Error(/Access Denied|authoriz/i.test(text) ? 'The test project has not been allowed to use its Sheet yet. See README.md.' : 'Not JSON: ' + text.slice(0, 200));
  }
}

async function hook(test, extra = {}) {
  const reply = await post({test, password: PASSWORD, ...extra});
  if (reply.error) throw new Error(test + ': ' + reply.error);
  return reply.result;
}

const HEADERS = {
  'Assigned Schedule': ['DayNum', 'Month', 'Course', 'Slot', 'Name', 'Shift', 'Year'],
  'Course Notes': ['Month', 'Day', 'Course', 'Note', 'Year'],
  Requests: ['Name', 'Month', 'Day', 'Timestamp', 'Year']
};

// The Sheet as it will be once January to June 2026 are in it (1,363 shifts), optionally without one month, or an empty one if the files are not here
function realTabs(leaveOut) {
  const fixtures = fixturesFolder();
  const read = name => JSON.parse(fs.readFileSync(path.join(fixtures, 'live', name), 'utf8'));
  const shifts = fixtures ? fs.readdirSync(path.join(fixtures, 'live')).filter(f => f !== 'notes.json').flatMap(f => read(f).entries).concat(JSON.parse(fs.readFileSync(path.join(fixtures, 'jan-jun-2026.json'), 'utf8')).entries) : [];
  const notes = fixtures ? read('notes.json').notes : [];
  const keep = item => `${item.month} ${item.year}` !== leaveOut;
  return {
    'Assigned Schedule': [HEADERS['Assigned Schedule'], ...shifts.filter(keep).map(e => [Number(e.date.split(' ')[1]), e.month, e.course, e.slot, e.name, 'S:' + e.shift, e.year])],
    'Course Notes': [HEADERS['Course Notes'], ...notes.filter(keep).map(n => [n.month, n.day, n.course, n.note, n.year])],
    Requests: [HEADERS.Requests]
  };
}

// Middle of several runs, as the page sees each answer and as measured inside the script
async function timeAnswers(times = 7) {
  const middle = list => list.slice().sort((a, b) => a - b)[Math.floor(list.length / 2)];
  const asked = {'nothing (start only)': {action: 'none'}, 'one month': {action: 'getSchedule', month: 'July', year: 2026}, 'a year': {action: 'getYear', year: 2026},
    'all course notes': {action: 'getCourseNotes', month: ''}, requests: {action: 'getRequests', month: 'July', year: 2026}, 'starter list': {action: 'getRoster'}};
  for (const [name, params] of Object.entries(asked)) {
    const took = [];
    for (let i = 0; i < times; i++) {
      const start = Date.now();
      await (await fetch(project().url + '?' + new URLSearchParams(params))).text();
      took.push(Date.now() - start);
    }
    console.log(name.padEnd(22), String(middle(took)).padStart(5), 'ms   ', took.join(' '));
  }
  for (const [name, took] of Object.entries(await hook('timeSteps', {times}))) console.log('  ' + name.padEnd(20), String(middle(took)).padStart(5), 'ms   ', took.join(' '));
}

module.exports = {project, post, hook, realTabs, HEADERS, PASSWORD};

if (require.main === module) {
  const [command, ...rest] = process.argv.slice(2);
  const commands = {
    push: async () => { await push(); console.log('Pushed, and Google is serving it.'); },
    reset: async () => { await hook('reset', {tabs: realTabs(rest.join(' '))}); console.log('The test Sheet is reset.'); },
    'sign-in': async () => {
      const {testStarterPassword, testSchedulerPassword} = require('./config.json');
      const settings = {STARTER_PASSWORD: testStarterPassword, SCHEDULER_PASSWORD: testSchedulerPassword, REQUIRE_SIGN_IN: rest[0] === 'off' ? null : 'yes'};
      for (const name in settings) await hook('setProperty', {name, value: settings[name]});
      console.log('The test passwords work, and a key is ' + (rest[0] === 'off' ? 'not needed.' : 'needed until the next reset.'));
    },
    time: () => timeAnswers(),
    url: async () => console.log(project().url)
  };
  if (!commands[command]) throw new Error('Use push, reset, sign-in, time or url');
  commands[command]().catch(err => { console.error(err.message); process.exitCode = 1; });
}
