// Position of a passage, or null when it is missing or ambiguous.
export function locate(text, passage) {
  if (!passage?.trim()) return null;
  const start = text.indexOf(passage);
  if (start === -1 || start !== text.lastIndexOf(passage)) return null;
  return { start, end: start + passage.length };
}

// The space around the old passage stays, whatever the suggestion starts or ends with.
export function replaceSelection(text, start, end, suggestion) {
  const old = text.slice(start, end);
  return text.slice(0, start) + old.match(/^\s*/)[0] + suggestion.trim() + old.match(/\s*$/)[0] + text.slice(end);
}
