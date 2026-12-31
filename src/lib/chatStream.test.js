import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readChatStream } from './chatStream.js';

const respond = (...chunks) => new Response(new ReadableStream({
  start(controller) {
    chunks.forEach(chunk => controller.enqueue(chunk));
    controller.close();
  },
}));
const data = (content) => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}`;

test('keeps every piece wherever the network splits the reply', async () => {
  const body = new TextEncoder().encode(
    `: ping\r\n${data('Héllo ')}\r\n\r\nevent: x\r\n${data('🐇 bunny')}\r\n\r\ndata: [DONE]\r\n\r\n`,
  );
  for (let i = 1; i < body.length; i++) {
    const text = await readChatStream(respond(body.slice(0, i), body.slice(i)), () => {});
    assert.equal(text, 'Héllo 🐇 bunny', `split at byte ${i}`);
  }
});

test('reads a last line with no newline and no space after the colon', async () => {
  const body = new TextEncoder().encode(data('end').replace('data: ', 'data:'));
  assert.equal(await readChatStream(respond(body), () => {}), 'end');
});

test('throws when the server sends an error inside the stream', async () => {
  const body = new TextEncoder().encode('data: {"error":{"message":"model overloaded"}}\n\n');
  await assert.rejects(readChatStream(respond(body), () => {}), /model overloaded/);
});
