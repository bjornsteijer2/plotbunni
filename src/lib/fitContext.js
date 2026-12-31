// Joins head + middle + tail within a token budget. The oldest lines of `middle` go first,
// so novel details (head) and concepts and the current scene (tail) survive.
export const fitContext = ({ head = '', middle = '', tail = '' }, maxTokens, countTokens) => {
  const lines = middle.split('\n');
  let start = 0;
  let text = head + middle + tail;
  while (countTokens(text) > maxTokens && start < lines.length) {
    start += Math.max(1, Math.floor((lines.length - start) * 0.1));
    text = head + lines.slice(start).join('\n') + tail;
  }
  // head + tail alone can still be too big: cut from the start as a last resort.
  while (countTokens(text) > maxTokens && text.length > 0) {
    text = text.substring(Math.max(100, Math.floor(text.length * 0.1)));
  }
  return text.trim();
};
