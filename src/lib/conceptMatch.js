// Writing without spaces between words: whole-word matching would find nothing there.
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

const mentions = (text, term) => {
  if (!term) return false;
  if (UNSPACED.test(term)) return text.includes(term);
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'iu').test(text);
};

// Ids of the concepts whose name or an alias appears in the text.
export const matchConcepts = (text, concepts) => concepts
  .filter((concept) => [concept.name, ...(concept.aliases || [])].some((term) => mentions(text, (term || '').trim())))
  .map((concept) => concept.id);
