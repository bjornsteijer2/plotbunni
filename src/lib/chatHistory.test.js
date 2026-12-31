import { test } from 'node:test';
import assert from 'node:assert/strict';
import { savable, toPayload } from './chatHistory.js';

const msg = (role, content, extra) => ({ id: content, role, content, ...extra });

test('the thinking placeholder and error messages are not saved', () => {
  const messages = [
    msg('user', 'hi'),
    msg('assistant', '...'),
    msg('assistant', 'AI endpoint not configured.', { error: 'AI endpoint not configured.' }),
    msg('assistant', 'half an answer\n\n--- Error: boom ---', { error: '\n\n--- Error: boom ---' }),
  ];
  assert.deepEqual(savable(messages, '...').map((m) => m.content), ['hi', 'half an answer']);
  assert.equal('error' in savable(messages, '...')[1], false);
});

test('only the last 200 messages are kept', () => {
  const saved = savable(Array.from({ length: 205 }, (_, i) => msg('user', `m${i}`)), '...');
  assert.equal(saved.length, 200);
  assert.equal(saved[0].content, 'm5');
});

test('two messages in a row from one side are sent as one', () => {
  assert.deepEqual(toPayload([msg('user', 'a'), msg('user', 'b'), msg('ai', 'c'), msg('assistant', 'd')]), [
    { role: 'user', content: 'a\n\nb' },
    { role: 'assistant', content: 'c\n\nd' },
  ]);
});
