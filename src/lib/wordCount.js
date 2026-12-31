const segmenter = new Intl.Segmenter(undefined, { granularity: 'word' });

export function countWords(text) {
  let count = 0;
  for (const part of segmenter.segment(text || '')) if (part.isWordLike) count += 1;
  return count;
}

// log is { date, start, excluded }. `excluded` is the change in words, since the last call,
// that did not come from typing: AI text, replace all, a restored version.
export function dailyProgress(log, today, total, excluded = 0) {
  let next = log?.date === today ? log : { date: today, start: total - excluded, excluded: 0 };
  if (excluded) next = { ...next, excluded: next.excluded + excluded };
  return { log: next, written: Math.max(0, total - next.start - next.excluded) };
}
