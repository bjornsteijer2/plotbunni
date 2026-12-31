// Reads the model's reply to a continuity check. Null means: show the reply as it is.
export function parseFindings(reply) {
  const text = (reply || '').match(/```(?:json)?\s*([\s\S]*?)```/)?.[1] ?? (reply || '');
  const list = text.slice(text.indexOf('['), text.lastIndexOf(']') + 1);
  try {
    const parsed = JSON.parse(list);
    if (!Array.isArray(parsed) || !parsed.every((f) => f && typeof f.quote === 'string')) return null;
    return parsed.map(({ quote, conflictsWith, explanation }) => ({ quote, conflictsWith: String(conflictsWith ?? ''), explanation: String(explanation ?? '') }));
  } catch {
    return null;
  }
}
