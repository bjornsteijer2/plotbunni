import { test } from 'node:test';
import assert from 'node:assert/strict';
import { savable, toPayload, trimHistory } from './chatHistory.js';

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

test('only the newest messages that fit are sent, starting with a question', () => {
  const history = ['user', 'assistant', 'user', 'assistant', 'user'].map((role, i) => ({ role, content: `${i}`.repeat(10) }));
  const length = (text) => text.length;
  const sent = (max, novelTokens = 0) => trimHistory(history, { max, novelTokens }, length).map((m) => m.content[0]);
  assert.deepEqual(sent(100), ['0', '1', '2', '3', '4']);
  assert.deepEqual(sent(35), ['2', '3', '4']);
  assert.deepEqual(sent(25), ['4']);
  assert.deepEqual(sent(1), ['4']);
  // Half is kept back for the novel when it needs that much.
  assert.deepEqual(sent(60, 1000), ['2', '3', '4']);
});
