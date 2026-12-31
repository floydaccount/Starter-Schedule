// Checks on the files as committed, with nothing to install. Run from the top of the repo: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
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

test('every control that main.js connects is on the page', () => {
  const ids = [...read('js/main.js').matchAll(/^on\('([^']+)'/gm)].map(m => m[1]);
  assert.ok(ids.length > 20);
  for (const id of ids) assert.ok(page.includes(`id="${id}"`), `no element with the id ${id}`);
});
