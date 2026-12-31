// Literal, Unicode-aware find and replace over a list of { id, content }.
const AROUND = 40;

export function findMatches(scenes, query, { matchCase = false, wholeWord = false } = {}) {
  if (!query) return [];
  let pattern = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // \p{M} keeps a word with a combining accent in one piece.
  if (wholeWord) pattern = `(?<![\\p{L}\\p{M}\\p{N}])${pattern}(?![\\p{L}\\p{M}\\p{N}])`;
  const regex = new RegExp(pattern, matchCase ? 'gu' : 'giu');
  return scenes.flatMap(({ id, content = '' }) => Array.from(content.matchAll(regex), (m) => ({
    sceneId: id,
    start: m.index,
    end: m.index + m[0].length,
    excerpt: content.slice(Math.max(0, m.index - AROUND), m.index + m[0].length + AROUND),
  })));
}

export const replaceMatches = (text, matches, replacement) => [...matches]
  .sort((a, b) => b.start - a.start)
  .reduce((result, { start, end }) => result.slice(0, start) + replacement + result.slice(end), text);
