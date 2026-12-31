import { test } from 'node:test';
import assert from 'node:assert/strict';
import { textHash, contextTextFor, summaryState } from './summaries.js';
import { generateContextWithRetry } from './aiContextUtils.js';

const long = (word) => `${word} `.repeat(300).trim();

test('the hash changes with the text', () => {
  assert.equal(textHash('abc'), textHash('abc'));
  assert.notEqual(textHash('abc'), textHash('abd'));
});

test('a summary is used only while its hash matches', () => {
  const scene = { content: long('alpha') };
  const entry = { summary: 'short', hash: textHash(scene.content) };
  assert.equal(contextTextFor(scene, entry), 'Summary: short');
  assert.equal(summaryState(scene, entry), 'current');
  assert.equal(summaryState({ content: long('beta') }, entry), 'stale');
  assert.equal(contextTextFor({ content: long('beta') }, entry), long('beta'));
  assert.equal(summaryState(scene, undefined), 'missing');
});

test('short scenes keep their full text', () => {
  const scene = { content: 'A few words.' };
  assert.equal(summaryState(scene, undefined), 'short');
  assert.equal(contextTextFor(scene, { summary: 'x', hash: textHash(scene.content) }), 'A few words.');
});

test('over budget, older scenes are summarised and the previous two stay in full', async () => {
  const ids = ['s1', 's2', 's3', 's4'];
  const scenes = Object.fromEntries(ids.map((id) => [id, { id, name: id, content: long(`word${id}`) }]));
  const summaries = Object.fromEntries(ids.map((id) => [id, { summary: `SUM-${id}`, hash: textHash(scenes[id].content) }]));
  const build = (contextLength, extra) => generateContextWithRetry({
    strategy: 'sceneText',
    baseData: { actOrder: ['a'], acts: { a: { chapterOrder: ['c'] } }, chapters: { c: { sceneOrder: ids } }, scenes, concepts: [], ...extra },
    targetData: { targetChapterId: 'c', targetSceneId: 's4' },
    aiProfile: { contextLength, maxOutputTokens: 100 },
    systemPromptText: '',
    userQueryText: '',
  });
  const roomy = await build(100000, { summaries });
  assert.doesNotMatch(roomy.contextString, /SUM-/);
  const tight = await build(roomy.estimatedTokens - 100, { summaries });
  assert.match(tight.contextString, /SUM-s1/);
  assert.doesNotMatch(tight.contextString, /words1 words1/);
  assert.match(tight.contextString, /words2 words2/);
  assert.match(tight.contextString, /words3 words3/);
  assert.doesNotMatch(tight.contextString, /SUM-s[23]/);
});
