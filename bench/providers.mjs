// One function per provider: send a single user message, return the answer text.
// Claude goes through the official SDK. OpenAI, DeepSeek, xAI (Grok) and Gemini are optional and use their public
// REST endpoints; set <PROVIDER>_MODEL to the model you want to compare (no default is assumed).
import Anthropic from '@anthropic-ai/sdk';

// $ per million tokens (input, output), for the cost estimate only.
export const PRICES = {
  'claude-opus-5-5': { in: 4, out: 20 },
  'claude-haiku-5-5': { in: 0.1, out: 0.5 },
};

let anthropic;
const claude = () => (anthropic ??= new Anthropic());

// Models with server-side refusal fallback; the others answer alone.
const FALLBACK = new Set(['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-fable-5-2']);
// Web fetch: the dynamic-filtering variant where the model supports it, else the basic one.
const fetchTool = (model) => (/haiku/.test(model) ? { type: 'web_fetch_20250910', name: 'web_fetch', max_uses: 8 } : { type: 'web_fetch_20260209', name: 'web_fetch', max_uses: 8 });

async function callClaude(model, prompt, { live }) {
  const messages = [{ role: 'user', content: prompt }];
  const base = { model, max_tokens: 16000, messages, ...(live ? { tools: [fetchTool(model)] } : {}) };
  const usage = { input_tokens: 0, output_tokens: 0 };
  let text = '';
  // pause_turn: a long server-tool turn can pause; send the partial turn back to let it continue.
  for (let turn = 0; turn < 5; turn++) {
    const res = FALLBACK.has(model)
      ? await claude().beta.messages.create({ ...base, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
      : await claude().messages.create(base);
    usage.input_tokens += res.usage?.input_tokens ?? 0;
    usage.output_tokens += res.usage?.output_tokens ?? 0;
    text += res.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
    if (res.stop_reason === 'refusal') throw new Error(`refusal (${res.stop_details?.category ?? 'no category'})`);
    if (res.stop_reason !== 'pause_turn') break;
    messages.push({ role: 'assistant', content: res.content });
  }
  return { text, usage };
}

// OpenAI and the services that speak the same chat-completions API (DeepSeek, xAI Grok).
const COMPATIBLE = {
  openai: { url: 'https://api.openai.com/v1/chat/completions', key: 'OPENAI_API_KEY', label: 'OpenAI' },
  deepseek: { url: 'https://api.deepseek.com/chat/completions', key: 'DEEPSEEK_API_KEY', label: 'DeepSeek' },
  xai: { url: 'https://api.x.ai/v1/chat/completions', key: 'XAI_API_KEY', label: 'xAI' },
};

async function callCompatible(provider, model, prompt) {
  const c = COMPATIBLE[provider];
  const r = await fetch(c.url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env[c.key]}` },
    body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }] }),
  });
  const body = await r.json();
  if (!r.ok) throw new Error(`${c.label} ${r.status}: ${body.error?.message ?? body.message ?? ''}`);
  return { text: body.choices?.[0]?.message?.content ?? '', usage: body.usage ?? null };
}

async function callGemini(model, prompt) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }] }),
  });
  const body = await r.json();
  if (!r.ok) throw new Error(`Gemini ${r.status}: ${body.error?.message ?? ''}`);
  return { text: (body.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join(''), usage: body.usageMetadata ?? null };
}

export async function callModel(model, prompt, opts = {}) {
  const [provider, id] = model.split(/:(.*)/s);
  if (COMPATIBLE[provider]) return callCompatible(provider, id, prompt);
  if (model.startsWith('gemini:')) return callGemini(model.slice(7), prompt);
  return callClaude(model, prompt, opts);
}
