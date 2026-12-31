import { test } from 'node:test';
import assert from 'node:assert/strict';
import { locate, replaceSelection } from './selection.js';

test('replaces only the selected range and keeps the space around it', () => {
  assert.equal(replaceSelection('One.\n\nTwo.\n\nThree.', 4, 12, '  New $& two.\n'), 'One.\n\nNew $& two.\n\nThree.');
});

test('locates a passage only when it occurs exactly once', () => {
  assert.deepEqual(locate('a bb c', 'bb'), { start: 2, end: 4 });
  assert.equal(locate('bb bb', 'bb'), null);
  assert.equal(locate('abc', 'x'), null);
  assert.equal(locate('abc', '  '), null);
});
