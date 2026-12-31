// Scene summaries stand in for older scenes when the AI context is full.
import { countWords } from './wordCount.js';

const SHORT = 150; // words; shorter scenes are always sent in full

// FNV-1a: only used to notice that a scene changed after it was summarised.
export function textHash(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < (text || '').length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return (hash >>> 0).toString(36);
}

export function summaryState(scene, entry) {
  if (countWords(scene?.content) < SHORT) return 'short';
  if (!entry?.summary) return 'missing';
  return entry.hash === textHash(scene.content) ? 'current' : 'stale';
}

export const contextTextFor = (scene, entry) =>
  (summaryState(scene, entry) === 'current' ? `Summary: ${entry.summary}` : scene?.content || '');
