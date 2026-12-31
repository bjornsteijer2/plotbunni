import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBackup, parseBackup, backupDue } from './backup.js';

const novel = {
  name: 'N',
  data: { synopsis: 'S', scenes: { s1: { content: 'text' } } },
  extras: { versions: [{ sceneId: 's1', text: 'old' }], chat: [{ content: 'hi' }], summaries: { s1: { summary: 'x' } } },
};

test('a backup keeps every field and all three extras', () => {
  assert.deepEqual(parseBackup(JSON.stringify(buildBackup([novel]))), [novel]);
});

test('a backup never contains an API token', () => {
  const output = JSON.stringify(buildBackup([{ ...novel, data: { profile: { apiToken: 'secret' } } }]));
  assert.ok(!output.includes('apiToken') && !output.includes('secret'));
});

test('anything that is not a backup is refused', () => {
  const bad = ['{}', 'not json', 'null', '{"format":"plotbunni-backup","version":2,"novels":[]}',
    '{"format":"plotbunni-backup","version":1,"novels":[{"name":"N"}]}'];
  bad.forEach((text) => assert.throws(() => parseBackup(text), text));
});

test('a reminder is due after a week, only if something changed', () => {
  const day = 86400000;
  const changed = [{ lastModified: new Date(2 * day).toISOString() }];
  assert.equal(backupDue(day, changed, 9 * day), true);
  assert.equal(backupDue(day, changed, 7 * day), false);
  assert.equal(backupDue(3 * day, changed, 30 * day), false);
});
