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
