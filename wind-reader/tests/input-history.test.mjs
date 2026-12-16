import test from 'node:test';
import assert from 'node:assert/strict';
import { createInputHistory } from '../v4/input-history.mjs';

test('input history keeps the last five unique values in priority order across reloads', () => {
  let value = null;
  const storage = () => ({ getItem: () => value, setItem: (_, content) => { value = content; } });
  const history = createInputHistory(storage);
  for (const entry of ['1', '2', '3', '4', '5', '6', '03.0', '', '10']) history.record('wind', entry);
  assert.deepEqual(createInputHistory(storage).recent('wind'), ['3', '6', '5', '4', '2']);
  history.clear();
  assert.deepEqual(createInputHistory(storage).recent('wind'), []);
});

test('Normal ranges are scoped to clubs and blocked storage stays usable during the session', () => {
  const history = createInputHistory(() => { throw Error('blocked'); });
  history.record('normal', '280');
  history.record('normal:1W', '285');
  history.record('normal:2W', '260');
  history.record('normal:3W', '240');
  history.record('normal:3W', '241.5');
  history.record('club', '4W');
  history.record('elevation', '-3.65');
  assert.deepEqual(history.recent('normal'), []);
  assert.deepEqual(history.recent('normal:1W'), ['285']);
  assert.deepEqual(history.recent('normal:2W'), ['260']);
  assert.deepEqual(history.recent('normal:3W'), ['240']);
  assert.deepEqual(history.recent('club'), []);
  assert.deepEqual(history.recent('elevation'), ['-3.65']);
});
