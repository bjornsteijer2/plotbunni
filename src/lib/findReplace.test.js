import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findMatches, replaceMatches } from './findReplace.js';

const texts = (...contents) => contents.map((content, i) => ({ id: `s${i}`, content }));
const found = (content, query, options) => findMatches(texts(content), query, options).map((m) => content.slice(m.start, m.end));

test('special characters match literally', () => {
  assert.deepEqual(found('a.c abc (x) .', '.'), ['.', '.']);
  assert.deepEqual(found('a.c abc (x)', '(x'), ['(x']);
});

test('case and whole word options; accented letters are letters', () => {
  assert.deepEqual(found('Ann ann', 'ann'), ['Ann', 'ann']);
  assert.deepEqual(found('Ann ann', 'ann', { matchCase: true }), ['ann']);
  assert.deepEqual(found('Ren René Ren\u0301 Ren.', 'Ren', { wholeWord: true }), ['Ren', 'Ren']);
});

test('reports the scene, position and an excerpt', () => {
  assert.deepEqual(findMatches(texts('no', 'say Alice now'), 'Alice'), [{ sceneId: 's1', start: 4, end: 9, excerpt: 'say Alice now' }]);
});

test('replacement is inserted literally, only at the given matches', () => {
  const content = 'aa bb aa bb aa';
  const matches = findMatches(texts(content), 'aa');
  assert.equal(replaceMatches(content, [matches[2], matches[0]], '$&!'), '$&! bb aa bb $&!');
});

test('an empty query or text finds nothing', () => {
  assert.deepEqual(findMatches(texts('abc'), ''), []);
  assert.deepEqual(findMatches([{ id: 's', content: undefined }], 'a'), []);
});

test('200,000 words are searched in under 200 ms', () => {
  const scenes = texts(...Array.from({ length: 200 }, () => 'The quick brown fox jumps over the lazy dog, again. '.repeat(100)));
  const start = performance.now();
  assert.equal(findMatches(scenes, 'fox', { wholeWord: true }).length, 20000);
  assert.ok(performance.now() - start < 200, `${performance.now() - start} ms`);
});
