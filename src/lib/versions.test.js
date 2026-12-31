import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addVersion } from './versions.js';

const add = (list, sceneId, text) => addVersion(list, { sceneId, text, reason: 'ai-accept', at: '2026-01-01T00:00:00.000Z' });

test('keeps a version with its reason and time', () => {
  assert.deepEqual(add([], 's1', 'one'), [{ sceneId: 's1', text: 'one', reason: 'ai-accept', at: '2026-01-01T00:00:00.000Z' }]);
});

test('skips empty text and a repeat of the latest text of that scene', () => {
  const list = add(add([], 's1', 'one'), 's2', 'two');
  assert.equal(add(list, 's1', '  \n'), list);
  assert.equal(add(list, 's1', 'one'), list);
  assert.equal(add(list, 's1', 'two').length, 3);
});

test('the 21st version drops the oldest of that scene only', () => {
  let list = add([], 's2', 'other');
  for (let i = 1; i <= 21; i++) list = add(list, 's1', `v${i}`);
  const texts = list.filter((v) => v.sceneId === 's1').map((v) => v.text);
  assert.equal(texts.length, 20);
  assert.equal(texts[0], 'v2');
  assert.equal(texts.at(-1), 'v21');
  assert.equal(list.filter((v) => v.sceneId === 's2').length, 1);
});
