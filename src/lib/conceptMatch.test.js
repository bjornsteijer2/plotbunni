import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchConcepts } from './conceptMatch.js';

const concept = (id, name, aliases = []) => ({ id, name, aliases });
const ids = (text, concepts) => matchConcepts(text, concepts);

test('matches whole words only', () => {
  const art = [concept('a', 'Art')];
  assert.deepEqual(ids('They start early', art), []);
  assert.deepEqual(ids('ART arrives.', art), ['a']);
});

test('matches aliases and names outside the Latin alphabet', () => {
  assert.deepEqual(ids('Иван ждёт', [concept('i', 'Иван')]), ['i']);
  assert.deepEqual(ids('the doc said', [concept('d', 'Dorothy', ['Doc'])]), ['d']);
  // Chinese and Japanese have no spaces between words.
  assert.deepEqual(ids('张伟走了', [concept('z', '张伟')]), ['z']);
});

test('an empty name or alias matches nothing', () => {
  assert.deepEqual(ids('anything', [concept('e', '', ['', '  '])]), []);
});
