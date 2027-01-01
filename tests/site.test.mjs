// Checks on the files as committed, with nothing to install. Run from the top of the repo: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = name => readFileSync(new URL(name, root), 'utf8').replace(/\r\n/g, '\n');
const list = (folder, ending) => readdirSync(new URL(folder, root)).filter(f => f.endsWith(ending)).sort().map(f => folder + f);

const page = read('index.html');
const modules = list('js/', '.js');
const styles = list('css/', '.css');
const importMap = JSON.parse(/<script type="importmap">([\s\S]*?)<\/script>/.exec(page)[1]).imports;

test('every module is in the import map, and nothing else is', () => {
  const wanted = modules.filter(f => f !== 'js/main.js').map(f => './' + f);
  assert.deepEqual(Object.keys(importMap).sort(), wanted);
  for (const [name, address] of Object.entries(importMap)) assert.equal(address.split('?')[0], name);
});

test('every module can be read by a browser', () => { // one typing mistake in main.js and the page stays empty
  const script = `const vm = require('vm'), fs = require('fs'); for (const f of process.argv.slice(1)) new vm.SourceTextModule(fs.readFileSync(f, 'utf8'), { identifier: f });`;
  execFileSync(process.execPath, ['--no-warnings', '--experimental-vm-modules', '-e', script, '--', ...modules], { cwd: root, stdio: ['ignore', 'ignore', 'pipe'] });
});

test('every file is loaded with the current version', () => {
  const hash = createHash('sha256');
  for (const f of [...modules, ...styles]) hash.update(f + '\n' + read(f));
  const version = hash.digest('hex').slice(0, 8);

  const loaded = [...page.matchAll(/(?:href|src)="((?:css|js)\/[^"]*)"/g)].map(m => m[1]);
  assert.deepEqual(loaded.map(a => a.split('?')[0]).sort(), [...styles, 'js/main.js'].sort());
  for (const address of [...loaded, ...Object.values(importMap)]) {
    assert.equal(address.split('?v=')[1], version, `${address}: a file has changed, so replace every v= in index.html with v=${version}`);
  }
});

test('modules only import things that exist, spelled exactly as they are', () => {
  for (const file of modules) {
    for (const [, names, from] of read(file).matchAll(/^import \{([^}]*)\} from '([^']*)';/gm)) {
      const target = from.replace('./', 'js/');
      assert.ok(modules.includes(target), `${file} imports ${from}, which is not in js/`);
      for (const name of names.split(',').map(n => n.trim())) {
        assert.match(read(target), new RegExp(`^export (async function|function|const|var|let) (.*, )?${name}\\b`, 'm'), `${file} needs ${name} from ${from}`);
      }
    }
  }
});

test('no code is written inside HTML tags', () => {
  for (const file of ['index.html', ...modules]) assert.doesNotMatch(read(file), /\son[a-z]+=\\?["']/, file);
});

test('every button that a screen draws is handled in main.js', () => {
  const main = read('js/main.js'), used = new Set();
  for (const file of ['index.html', ...modules]) for (const [, act] of read(file).matchAll(/(?:data-act="|\b(?:link|btn)\(')([a-zA-Z]+)["']/g)) used.add(act);
  assert.ok(used.size > 10);
  for (const act of used) assert.match(main, new RegExp(`^  ${act}:`, 'm'), `main.js has nothing for data-act="${act}"`);
});

// Runs js/config.js as if the page had this address. Gives the backend it chose, or stops with what the page then shows.
let runs = 0;
async function backendFor(address) {
  globalThis.location = new URL(address);
  globalThis.document = { body: { innerHTML: '' } };
  try {
    const config = await import('data:text/javascript,' + encodeURIComponent(read('js/config.js') + `// ${++runs}`));
    return { url: config.BACKEND_URL };
  } catch (error) {
    return { stopped: document.body.innerHTML || String(error) };
  }
}
const live = /LIVE_URL = '([^']+)'/.exec(read('js/config.js'))[1];
const testProject = 'https://script.google.com/macros/s/AKfy-test_123/exec';

test('on localhost, ?backend= can be a localhost address or a Google script', async () => {
  for (const page of ['http://localhost:8788/Starter-Schedule/', 'http://127.0.0.1:8788/']) {
    for (const backend of [testProject, 'http://localhost:8787/', 'http://127.0.0.1:8787/exec']) {
      assert.deepEqual(await backendFor(`${page}?backend=${backend}`), { url: backend });
      assert.deepEqual(await backendFor(`${page}?backend=${encodeURIComponent(backend)}`), { url: backend });
    }
    assert.deepEqual(await backendFor(page), { url: live });
  }
});

test('on localhost, any other ?backend= stops the page and never means the live script', async () => {
  const refused = ['', 'test', 'script.google.com/macros/s/AKfy-test_123/exec', 'http://script.google.com/macros/s/AKfy-test_123/exec',
    'https://script.google.com/macros/s/AKfy-test_123/dev', 'https://script.google.com/macros/s//exec', testProject + '/more', testProject + '?a=b',
    'https://script.google.com.example.com/macros/s/AKfy-test_123/exec', 'https://example.com/' + testProject, 'http://localhost@example.com/exec'];
  for (const backend of refused) {
    const result = await backendFor('http://localhost:8788/?backend=' + encodeURIComponent(backend));
    assert.match(result.stopped || '', /This page has stopped, and nothing was sent/, `"${backend}" gave ${JSON.stringify(result)}`);
  }
});

test('away from localhost, ?backend= is ignored', async () => {
  for (const page of ['https://example.github.io/Starter-Schedule/', 'https://localhost.example.com/']) {
    for (const backend of [testProject, 'http://localhost:8787/', 'test']) {
      assert.deepEqual(await backendFor(`${page}?backend=${encodeURIComponent(backend)}`), { url: live });
    }
  }
});

test('config.js is the only file that names a script address', () => {
  for (const file of ['index.html', ...modules]) if (file !== 'js/config.js') assert.doesNotMatch(read(file), /script\.google\.com/, file);
});

test('no shifts or starter names are written into the page', () => {
  assert.ok(!modules.includes('js/schedule-2026.js'));
  for (const file of ['index.html', ...modules]) assert.doesNotMatch(read(file), /[{,] *(shift|name): ?["']\w/, file);
});

test('names, notes and times are escaped before they go into HTML', async () => {
  const { esc } = await import('data:text/javascript,' + encodeURIComponent(read('js/escape.js')));
  assert.equal(esc(`<img src=x onerror="alert('hi')"> & Co`), '&lt;img src=x onerror=&quot;alert(&#39;hi&#39;)&quot;&gt; &amp; Co');
  assert.equal(esc(undefined), '');
  for (const f of list('js/', '.js')) assert.doesNotMatch(read(f), /<[^'\n]*>' ?\+ ?\w+\.(name|note|shift|course)\b/, f);
});
