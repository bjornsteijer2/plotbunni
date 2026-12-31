const KEPT = 200;

// What goes to storage: no "thinking" placeholder and no error text.
// `error` on a message is the part of its content that reports a failure.
export const savable = (messages, placeholder) => messages
  .map(({ error, ...message }) => (error ? { ...message, content: message.content.replace(error, '') } : message))
  .filter((message) => message.content.trim() && message.content !== placeholder)
  .slice(-KEPT);

// A reply that was not saved leaves two questions in a row, which some endpoints reject.
export const toPayload = (history) => history.reduce((payload, { role, content }) => {
  const sender = role === 'ai' ? 'assistant' : role;
  const last = payload.at(-1);
  if (last?.role === sender) last.content += `\n\n${content}`;
  else payload.push({ role: sender, content });
  return payload;
}, []);

// The newest messages that fit, starting with a question. The last one is always kept.
// `max` is the room for history and novel together: up to half is left for the novel.
export const trimHistory = (history, { max, novelTokens = 0 }, count) => {
  let room = max - Math.min(novelTokens, Math.floor(max / 2));
  let start = history.length;
  while (start > 0) {
    room -= count(history[start - 1].content);
    if (room < 0 && start < history.length) break;
    start -= 1;
  }
  while (start < history.length - 1 && history[start].role !== 'user') start += 1;
  return history.slice(start);
};
