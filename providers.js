// AI provider calls. On desktop this runs in the Electron main process (no CORS,
// keys never reach the renderer). On mobile the same file is loaded as a page
// script and requests go through Capacitor's native HTTP, which also skips CORS.
//
// Two wire formats cover every supported service:
//   "openai"    – OpenAI-compatible /chat/completions (OpenAI, DeepSeek, NVIDIA NIM,
//                 Google Gemini's OpenAI endpoint, Ollama, LM Studio, OpenRouter, Groq,
//                 Mistral, xAI, Together, any custom compatible server)
//   "anthropic" – Anthropic Messages API
// Messages always arrive in OpenAI shape and are translated here when needed.

(function (root) {
const TIMEOUT_MS = 120_000;

function validateProvider(p) {
  if (!p || typeof p !== 'object') throw new Error('No AI connection selected.');
  let url;
  try { url = new URL(String(p.baseUrl)); } catch { throw new Error('The connection has an invalid base URL.'); }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('Base URL must start with http:// or https://');
  if (p.type !== 'openai' && p.type !== 'anthropic') throw new Error('Unknown connection type.');
  return { type: p.type, baseUrl: url.href.replace(/\/+$/, ''), model: String(p.model || '').trim() };
}

async function readBody(res) {
  const text = await res.text();
  try { return JSON.parse(text); } catch { return { raw: text }; }
}

function errorMessage(body, res) {
  const e = body && (body.error || body);
  const msg = (e && (e.message || e.msg || e.detail || (typeof e === 'string' ? e : ''))) ||
    (Array.isArray(body) && body[0]?.error?.message) || body?.raw?.slice(0, 300) || res.statusText;
  return `${res.status} ${msg}`.trim();
}

function networkError(err, baseUrl) {
  if (err.name === 'TimeoutError' || err.name === 'AbortError') return new Error('The AI took too long to answer (timed out).');
  const local = /localhost|127\.0\.0\.1/.test(baseUrl);
  return new Error(local
    ? `Couldn't reach ${baseUrl}. Is the local server (e.g. Ollama / LM Studio) running?`
    : `Couldn't reach ${baseUrl}: ${err.cause?.code || err.message}`);
}

async function request(url, init, baseUrl) {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (err) {
    throw networkError(err, baseUrl);
  }
}

function openaiHeaders(key) {
  const h = { 'Content-Type': 'application/json', 'X-Title': 'Squawk AI' };
  if (key) h.Authorization = `Bearer ${key}`;
  return h;
}

function anthropicHeaders(key) {
  return { 'Content-Type': 'application/json', 'x-api-key': key || '', 'anthropic-version': '2023-06-01' };
}

async function openaiChat(p, key, messages, temperature, maxTokens) {
  let body = { model: p.model, messages, temperature, max_tokens: maxTokens };
  // Some models reject max_tokens or temperature; retry once without the offending field.
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await request(`${p.baseUrl}/chat/completions`, {
      method: 'POST', headers: openaiHeaders(key), body: JSON.stringify(body),
    }, p.baseUrl);
    const json = await readBody(res);
    if (res.ok) {
      let content = json?.choices?.[0]?.message?.content;
      if (Array.isArray(content)) content = content.map((c) => c.text || '').join('');
      return String(content || '');
    }
    const msg = errorMessage(json, res);
    if (res.status === 400 && /max_completion_tokens/i.test(msg) && 'max_tokens' in body) {
      body = { ...body, max_completion_tokens: body.max_tokens };
      delete body.max_tokens;
      continue;
    }
    if (res.status === 400 && /temperature/i.test(msg) && 'temperature' in body) {
      body = { ...body };
      delete body.temperature;
      continue;
    }
    throw new Error(msg);
  }
  throw new Error('The AI rejected the request.');
}

function toAnthropicContent(content) {
  if (typeof content === 'string') return content;
  return content.map((part) => {
    if (part.type !== 'image_url') return { type: 'text', text: part.text || '' };
    const m = /^data:([^;]+);base64,(.*)$/s.exec(part.image_url?.url || '');
    if (!m) return { type: 'text', text: '[image]' };
    return { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } };
  });
}

async function anthropicChat(p, key, messages, temperature, maxTokens) {
  const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
  const rest = messages.filter((m) => m.role !== 'system')
    .map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: toAnthropicContent(m.content) }));
  let body = { model: p.model, system, messages: rest, temperature: Math.min(temperature, 1), max_tokens: maxTokens };
  // Newer Claude models (Haiku/Sonnet/Opus 5.5, Fable) reject sampling settings; retry once without them.
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await request(`${p.baseUrl}/messages`, {
      method: 'POST', headers: anthropicHeaders(key), body: JSON.stringify(body),
    }, p.baseUrl);
    const json = await readBody(res);
    if (res.ok) return (json.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
    const msg = errorMessage(json, res);
    if (res.status === 400 && /temperature|sampling/i.test(msg) && 'temperature' in body) {
      body = { ...body };
      delete body.temperature;
      continue;
    }
    throw new Error(msg);
  }
  throw new Error('The AI rejected the request.');
}

async function chat(provider, key, messages, temperature = 0.9, maxTokens = 2048) {
  const p = validateProvider(provider);
  if (!p.model) throw new Error('Pick a model for this connection first.');
  if (!Array.isArray(messages) || !messages.length) throw new Error('Nothing to send.');
  const t = Number.isFinite(+temperature) ? Math.max(0, Math.min(2, +temperature)) : 0.9;
  return p.type === 'anthropic'
    ? anthropicChat(p, key, messages, t, maxTokens)
    : openaiChat(p, key, messages, t, maxTokens);
}

async function listModels(provider, key) {
  const p = validateProvider(provider);
  const headers = p.type === 'anthropic' ? anthropicHeaders(key) : openaiHeaders(key);
  const res = await request(`${p.baseUrl}/models${p.type === 'anthropic' ? '?limit=100' : ''}`, { headers }, p.baseUrl);
  const json = await readBody(res);
  if (!res.ok) throw new Error(errorMessage(json, res));
  const list = json.data || json.models || [];
  return list.map((m) => String(m.id || m.name || '').replace(/^models\//, '')).filter(Boolean).sort();
}

const api = { chat, listModels };
if (typeof module === 'object' && module.exports) module.exports = api;
else root.SquawkProviders = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
