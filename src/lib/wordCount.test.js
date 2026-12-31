import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countWords, dailyProgress } from './wordCount.js';

test('Markdown symbols are not words and "don\'t" is one word', () => {
  assert.equal(countWords("## **Don't** stop --- _now_!\n\n> * go"), 4);
  assert.equal(countWords(''), 0);
  assert.equal(countWords(undefined), 0);
});

test('a new day starts at zero', () => {
  const day1 = dailyProgress(null, '2026-01-01', 100, 0);
  assert.equal(day1.written, 0);
  const typed = dailyProgress(day1.log, '2026-01-01', 130, 0);
  assert.equal(typed.written, 30);
  assert.equal(typed.log, day1.log);
  assert.equal(dailyProgress(typed.log, '2026-01-02', 130, 0).written, 0);
});

test('excluded words are not counted, also as the first change of a day', () => {
  const start = dailyProgress(null, 'd', 1000, 0);
  const afterAi = dailyProgress(start.log, 'd', 1700, 500); // 200 typed, 500 by AI
  assert.equal(afterAi.written, 200);
  assert.equal(dailyProgress(afterAi.log, 'd', 1600, -100).written, 200); // AI shortened the text
  assert.equal(dailyProgress(null, 'd', 1500, 500).written, 0);
});

test('deleting text never shows a negative count', () => {
  const start = dailyProgress(null, 'd', 100, 0);
  assert.equal(dailyProgress(start.log, 'd', 20, 0).written, 0);
});

test('200,000 words are counted in under a second', () => {
  const text = 'The quick brown fox jumps over the lazy dog, again. '.repeat(100);
  const start = performance.now();
  let total = 0;
  for (let i = 0; i < 200; i++) total += countWords(text);
  assert.equal(total, 200000);
  assert.ok(performance.now() - start < 1000, `${performance.now() - start} ms`);
});
