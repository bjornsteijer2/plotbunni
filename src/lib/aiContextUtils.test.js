import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateContextWithRetry } from './aiContextUtils.js';

test('room is left for the scene text that goes along with the request', async () => {
  const scenes = { s1: { id: 's1', name: 'One', content: 'word word word word\n'.repeat(500) }, s2: { id: 's2', name: 'Two', content: '' } };
  const context = (currentSceneText) => generateContextWithRetry({
    strategy: 'sceneText',
    baseData: { actOrder: ['a'], acts: { a: { id: 'a', chapterOrder: ['h'] } }, chapters: { h: { id: 'h', sceneOrder: ['s1', 's2'] } }, scenes, concepts: [] },
    targetData: { targetChapterId: 'h', targetSceneId: 's2', currentSceneText },
    aiProfile: { contextLength: 3000, maxOutputTokens: 500 },
    systemPromptText: 'system',
    userQueryText: 'query',
  });
  const without = await context('');
  const long = await context('text '.repeat(800));
  assert.ok(without.estimatedTokens - long.estimatedTokens >= 800, `${without.estimatedTokens} and ${long.estimatedTokens}`);
});
