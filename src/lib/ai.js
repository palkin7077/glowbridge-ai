// Browser-side AI client. The Gemini API key never reaches the browser:
// every request goes to our own server at /api/ai, which calls Gemini.
export async function generate(prompt, { json = false } = {}) {
  const res = await fetch('/api/ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, json }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `AI request failed (${res.status}).`);
  return data.text || '';
}

export async function aiStatus() {
  try {
    const res = await fetch('/api/health');
    return res.ok ? await res.json() : { ai: false };
  } catch {
    return { ai: false };
  }
}
