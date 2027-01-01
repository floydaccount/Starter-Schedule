// Edit Schedule: which entry of a box's list is meant by the letters typed. The names here are invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const code = readFileSync(new URL('../js/typing-rules.js', import.meta.url), 'utf8');
const { alike, clockText, minutesOf, needsWord, pickTyped, shiftFrom } = await import('data:text/javascript,' + encodeURIComponent(code));
const people = [['Wanda', 'off'], ['Xi', 'busy', 'Links Early'], ['Xi M', 'other'], ['Yan', 'other'], ['Yan A', 'free'], ['Yan B', 'free'], ['Zed', 'busy', 'Harbor Late'], ['Zoe', 'free']].map(([name, group, why]) => ({ name, group, why }));
const pick = (typed, was = null) => pickTyped(typed, people, ['7-3', '7-2', '10-5'], was);

test('the first letters choose the first person in the list who can work', () => {
  assert.deepEqual(pick('y'), { name: 'Yan A', shift: '7-3' });
  assert.deepEqual(pick('yan b'), { name: 'Yan B', shift: '7-3' });
  assert.deepEqual(pick('z'), { name: 'Zoe', shift: '7-3' });
  assert.deepEqual(pick('WA'), { name: 'Wanda', shift: '7-3' });
});

test('nothing outside the list can be chosen, and it says why', () => {
  assert.match(pick('yan c').no, /“yan c” isn’t in the list/);
  assert.match(pick('q').no, /isn’t in the list/);
  assert.match(pick('zed').no, /Zed already works Harbor Late/);
  assert.match(pick('xi').no, /Xi already works Links Early/); // and not Xi M instead
});

test('numbers choose one of the usual times', () => {
  assert.deepEqual(pick('zoe 7-2'), { name: 'Zoe', shift: '7-2' });
  assert.deepEqual(pick('1', { name: 'Zoe', shift: '7-3' }), { name: 'Zoe', shift: '10-5' });
  assert.match(pick('5-9', { name: 'Zoe', shift: '7-3' }).no, /Other hours/);
  assert.match(pick('7').no, /name first/);
});

test('the same person keeps the time the box had', () => {
  assert.deepEqual(pick('zoe', { name: 'Zoe', shift: '10-5' }), { name: 'Zoe', shift: '10-5' });
  assert.deepEqual(pick('yan', { name: 'Zoe', shift: '10-5' }), { name: 'Yan A', shift: '7-3' });
});

test('a new name is compared with the ones in the list', () => {
  const names = ['Wanda', 'Yan A', 'Yan B', 'Zedekiah Q'];
  assert.deepEqual(alike('Yan C', names), ['Yan A', 'Yan B']);
  assert.deepEqual(alike('Wamda', names), ['Wanda']);
  assert.deepEqual(alike('Zedekiahh', names), ['Zedekiah Q']);
  assert.deepEqual(alike('Ona', names), []);
});

test('hours on the half hour are written the way the schedule has them', () => {
  for (const shift of ['7-3', '9-6', '8:30-6', '7-1:30', '11:30-5', '12-6', '7-12', '10:30-6']) assert.equal(shiftFrom(...minutesOf(shift)), shift);
  assert.equal(clockText(450), '7:30 AM');
  assert.equal(clockText(720), '12:00 PM');
  assert.equal(minutesOf('9-float'), null);
});

test('a note that Google Sheets would turn into a date or a sum needs a word with it', () => {
  for (const note of ['9:00', '12:00 pm', '1/15', '7-3', '=1+1', 'Jan 5', '2027']) assert.equal(needsWord(note), true, note);
  for (const note of ['', 'Opens 9:00', '12:00 Shotgun', 'Harbor Closed', 'May the 4th', 'Tourney- 2 tees']) assert.equal(needsWord(note), false, note);
});
