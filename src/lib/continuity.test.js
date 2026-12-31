import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFindings } from './continuity.js';

const finding = { quote: 'blue eyes', conflictsWith: 'Alice has green eyes', explanation: 'Eye colour changes.' };

test('reads a JSON list with or without a code fence or surrounding words', () => {
  const json = JSON.stringify([finding]);
  for (const reply of [json, `\`\`\`json\n${json}\n\`\`\``, `Here you go:\n\`\`\`\n${json}\n\`\`\`\nDone.`, `Findings: ${json}`]) {
    assert.deepEqual(parseFindings(reply), [finding], reply);
  }
  assert.deepEqual(parseFindings('[]'), []);
});

test('a reply that is not a list of findings gives null, so it can be shown as text', () => {
  for (const reply of ['Looks fine to me.', 'See [1] and [2].', '{"quote":"x"}', '[1, 2]', '']) assert.equal(parseFindings(reply), null, reply);
});
