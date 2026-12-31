// Remembers every scrolled ancestor of an element; the returned function puts them back.
export function keepScroll(element) {
  const saved = [];
  for (let el = element.parentElement; el; el = el.parentElement) {
    if (el.scrollTop) saved.push([el, el.scrollTop]);
  }
  return () => saved.forEach(([el, top]) => { el.scrollTop = top; });
}

// Fits a textarea to its text. Collapsing it to measure shortens the page, which makes
// the browser scroll up, so the scroll positions are restored afterwards.
export function autoGrow(textarea, restoreScroll = keepScroll(textarea)) {
  textarea.style.height = '0px';
  textarea.style.height = `${textarea.scrollHeight}px`;
  restoreScroll();
}

// Maps a click on a text preview to the matching position in its source text.
// Null for keyboard or programmatic clicks, which have no position.
export function clickedOffset(event, source) {
  if (!event.detail) return null;
  const hit = document.caretRangeFromPoint?.(event.clientX, event.clientY);
  if (!hit) return null;
  const nodes = document.createTreeWalker(event.currentTarget, NodeFilter.SHOW_TEXT);
  // A click beside or between lines hits no text: then use the end of the clicked block.
  const block = event.target === event.currentTarget ? null : event.target;
  let end = 0;
  let blockEnd = null;
  for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
    const start = source.indexOf(node.textContent, end);
    if (node === hit.startContainer) return start < 0 ? end : start + hit.startOffset;
    if (start >= 0) end = start + node.textContent.length;
    if (block?.contains(node)) blockEnd = end;
  }
  return blockEnd;
}

// Puts the caret at offset and scrolls so that its line stays under the pointer.
export function placeCaret(textarea, offset, pointerY) {
  const { value } = textarea;
  const { height } = textarea.style;
  textarea.value = value.slice(0, offset);
  textarea.style.height = '0px';
  const caretBottom = textarea.scrollHeight; // height of the text up to the caret
  textarea.value = value;
  textarea.style.height = height;
  textarea.setSelectionRange(offset, offset);
  const delta = textarea.getBoundingClientRect().top + caretBottom - 20 - pointerY;
  for (let el = textarea.parentElement; el; el = el.parentElement) {
    if (el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY)) {
      el.scrollTop += delta;
      return;
    }
  }
  window.scrollBy(0, delta);
}
