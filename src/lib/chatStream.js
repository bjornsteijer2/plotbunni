// Reads an OpenAI-compatible streamed reply.

// The text carried by one line of the stream. Throws if the server reports an error in it.
export function parseStreamLine(line, onBadLine) {
  if (!line.startsWith('data:')) return ''; // blank lines, comments and event names
  const data = line.slice(5).trim();
  if (!data || data === '[DONE]') return '';
  let parsed;
  try {
    parsed = JSON.parse(data);
  } catch (error) {
    console.error('Error parsing stream JSON chunk:', error, data);
    onBadLine?.();
    return '';
  }
  if (parsed.error) throw new Error(parsed.error.message || JSON.stringify(parsed.error));
  return parsed.choices?.[0]?.delta?.content || '';
}

// Calls onText with each new piece of text and resolves to the whole reply.
export async function readChatStream(response, onText, onBadLine) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let text = '';
  const take = (line) => {
    const piece = parseStreamLine(line, onBadLine);
    if (!piece) return;
    text += piece;
    onText(piece);
  };
  for (;;) {
    const { value, done } = await reader.read();
    buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = done ? '' : lines.pop(); // the last line may be only half received
    lines.forEach(line => take(line.replace(/\r$/, '')));
    if (done) return text;
  }
}
