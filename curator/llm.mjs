// Optional LLM polish for host intros. OFF unless MF_LLM_URL + MF_LLM_KEY are set (any OpenAI-compatible /chat/completions endpoint).
// The deterministic curator always runs first and its text is the fallback. Guard: the model may only reword; every number or year in
// its output must already appear in the source facts, and the length is capped. Anything else is discarded.
const URL_ = process.env.MF_LLM_URL, KEY = process.env.MF_LLM_KEY, MODEL = process.env.MF_LLM_MODEL || 'gpt-4o-mini';
export const enabled = () => !!(URL_ && KEY);
const nums = (s) => new Set((String(s).match(/\d[\d,.]*/g) || []).map(x => x.replace(/[,.]+$/, '')));
export function guard(out, facts) { if (!out || out.length > 340 || out.length < 30) return false; const f = nums(facts); for (const n of nums(out)) if (!f.has(n)) return false; return !/\b(as an ai|i cannot)\b/i.test(out); }
export async function polish(draft, facts, host) {
  if (!enabled()) return draft;
  try {
    const r = await fetch(URL_, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` }, signal: AbortSignal.timeout(15000), body: JSON.stringify({ model: MODEL, temperature: 0.7, max_tokens: 140, messages: [{ role: 'system', content: `You write two-sentence on-air intros for ${host.name}, a ${host.style} host of a public-domain TV channel. Use only the facts given. Never invent dates, names or numbers. Plain, warm, no hype.` }, { role: 'user', content: `Facts: ${facts}\nDraft: ${draft}\nRewrite the draft in the host's voice.` }] }) });
    const j = await r.json(); const out = j.choices?.[0]?.message?.content?.trim();
    return guard(out, facts + ' ' + draft) ? out : draft;
  } catch { return draft; }
}
