// Clean Up Names: what the choices on the screen turn into. The names here are invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const code = readFileSync(new URL('../js/names-rules.js', import.meta.url), 'utf8');
const { nmChoices, nmIsSaved, nmKey, nmMonths, nmWhen, nmWho } = await import('data:text/javascript,' + encodeURIComponent(code));

const pair = { names: ['Zed', 'Zed Q'], keep: 'Zed Q' };
const several = { names: ['Yan', 'Yan A', 'Yan B'], keep: null };
const spellings = { names: ['Xena', 'xena', 'Xena.'], keep: 'Xena' };
const choose = (picks, renames = {}) => nmChoices([pair, several, spellings], new Map(picks.map(([s, pick]) => [nmKey(s), pick])), new Map(Object.entries(renames)));

test('nothing is sent for a question that is not answered, or skipped', () => {
  assert.deepEqual(choose([]), { merges: [], different: [], missing: false });
  assert.deepEqual(choose([[pair, { kind: 'skip' }]]), { merges: [], different: [], missing: false });
});

test('the same person keeps the chosen name', () => {
  assert.deepEqual(choose([[pair, { kind: 'same', keep: 'Zed Q' }]]).merges, [{ from: 'Zed', to: 'Zed Q' }]);
  assert.deepEqual(choose([[pair, { kind: 'same', keep: 'Zed' }]]).merges, [{ from: 'Zed Q', to: 'Zed' }]);
  assert.deepEqual(choose([[spellings, { kind: 'same', keep: 'Xena' }]]).merges, [{ from: 'xena', to: 'Xena' }, { from: 'Xena.', to: 'Xena' }]);
  assert.equal(choose([[pair, { kind: 'same', keep: '' }]]).missing, true);
});

test('a first name that fits several people never joins those people together', () => {
  assert.equal(nmWho(several), 'Yan');
  assert.equal(nmWho(pair), '');
  assert.equal(nmWho(spellings), '');
  assert.deepEqual(choose([[several, { kind: 'same', keep: 'Yan B' }]]).merges, [{ from: 'Yan', to: 'Yan B' }]);
  assert.deepEqual(choose([[several, { kind: 'different' }]]).different, [['Yan', 'Yan A'], ['Yan', 'Yan B']]);
});

test('different people are remembered in pairs', () => {
  assert.deepEqual(choose([[pair, { kind: 'different' }]]), { merges: [], different: [['Zed', 'Zed Q']], missing: false });
  assert.equal(choose([[spellings, { kind: 'different' }]]).different.length, 3);
});

test('a name that is itself changed is followed to where it ends up', () => {
  const same = [[pair, { kind: 'same', keep: 'Zed Q' }]];
  assert.deepEqual(choose(same, { 'Zed Q': 'Zed Quinn' }).merges, [{ from: 'Zed', to: 'Zed Quinn' }, { from: 'Zed Q', to: 'Zed Quinn' }]);
  assert.deepEqual(choose(same, { Zed: 'Zed Q' }).merges, [{ from: 'Zed', to: 'Zed Q' }]);
  assert.deepEqual(choose(same, { 'Zed Q': 'Zed' }).merges, [{ from: 'Zed', to: 'Zed Q' }, { from: 'Zed Q', to: 'Zed' }]);
  assert.deepEqual(choose([], { constructor: 'Zed' }).merges, [{ from: 'constructor', to: 'Zed' }]);
});

test('after a dropped connection, only changes that are all there count as saved', () => {
  const review = { names: [{ name: 'Zed Q' }, { name: 'Yan' }, { name: 'Yan A' }], likely: [several] };
  assert.equal(nmIsSaved(review, { merges: [{ from: 'Zed', to: 'Zed Q' }], different: [] }), true);
  assert.equal(nmIsSaved(review, { merges: [{ from: 'Zed', to: 'Zed Q' }, { from: 'Yan', to: 'Yan A' }], different: [] }), false);
  assert.equal(nmIsSaved(review, { merges: [], different: [['Yan', 'Yan B']] }), false);
  assert.equal(nmIsSaved(review, { merges: [], different: [['Zed', 'Zed Q']] }), true);
});

test('months and times read naturally', () => {
  assert.equal(nmMonths([]), '');
  assert.equal(nmMonths(['January 2026', 'February 2026', 'March 2026', 'October 2026']), 'Jan to Mar, Oct 2026');
  assert.equal(nmMonths(['June 2026', 'December 2026', 'January 2027']), 'Jun, Dec 2026 to Jan 2027');
  assert.equal(nmMonths([{ month: 'November', year: 2026 }, { month: 'December', year: 2026 }, { month: 'January', year: 2027 }]), 'Nov 2026 to Jan 2027');
  assert.equal(nmMonths([{ month: null, year: null }]), '');
  assert.equal(nmWhen('2027-01-02 10:15'), 'January 2, 2027 at 10:15 AM');
  assert.equal(nmWhen('2027-12-31 00:05'), 'December 31, 2027 at 12:05 AM');
  assert.equal(nmWhen('2027-12-31 12:30'), 'December 31, 2027 at 12:30 PM');
  assert.equal(nmWhen('yesterday'), 'yesterday');
});
