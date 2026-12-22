// Thin wrapper around the Google Gemini API (free tier). Works only when GEMINI_API_KEY is set;
// every caller has a rule-based fallback, so the app never depends on it.
const { httpError } = require('../utils/http')

const enabled = () => !!process.env.GEMINI_API_KEY
const model = () => process.env.AI_MODEL || 'gemini-3.5-flash-lite'

async function complete({ system, user, messages, maxTokens = 700 }) {
  if (!enabled()) throw httpError(503, 'AI is not configured. Add GEMINI_API_KEY to backend/.env and restart the server.')
  const msgs = messages || [{ role: 'user', content: user }]
  const contents = msgs.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }))
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), 30000)
  let res
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model()}:generateContent`, {
      method: 'POST',
      signal: ctl.signal,
      headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents,
        generationConfig: { maxOutputTokens: maxTokens * 3 }, // Gemini thinking tokens also count against this limit
      }),
    })
  } catch (e) {
    throw httpError(504, e.name === 'AbortError' ? 'AI took too long to answer. Please try again.' : 'Could not reach the AI service.')
  } finally {
    clearTimeout(timer)
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    console.error(`Gemini error ${res.status}:`, detail.slice(0, 300))
    if (res.status === 400 || res.status === 401 || res.status === 403) throw httpError(502, 'The AI key was rejected. Check GEMINI_API_KEY in backend/.env.')
    if (res.status === 429) throw httpError(429, 'The AI service is busy right now. Try again in a minute.')
    throw httpError(502, `AI service error (${res.status}).`)
  }
  const data = await res.json()
  const text = (data.candidates?.[0]?.content?.parts || [])
    .map((p) => p.text || '')
    .join('\n')
    .trim()
  if (!text) throw httpError(502, 'The AI returned an empty answer.')
  return text
}

// Meaning-based search. Returns null when it is not available, so callers can fall back to keywords.
async function embed(texts) {
  if (!enabled()) return null
  const name = `models/${process.env.EMBED_MODEL || 'gemini-embedding-001'}`
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/${name}:batchEmbedContents`, {
      method: 'POST',
      signal: AbortSignal.timeout(30000),
      headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({ requests: texts.map((t) => ({ model: name, content: { parts: [{ text: t }] }, outputDimensionality: 256 })) }),
    })
    if (!res.ok) {
      console.error(`Embedding error ${res.status}`)
      return null
    }
    return (await res.json()).embeddings.map((e) => e.values)
  } catch (e) {
    console.error('Embedding failed:', e.message)
    return null
  }
}

// Per-user hourly cap so a runaway client can't burn through the API budget.
const hits = new Map(),
  LIMIT = 20,
  WINDOW = 36e5
function limit(userId, max = LIMIT, bucket = 'ai') {
  const key = `${bucket}:${userId}`,
    now = Date.now(),
    list = (hits.get(key) || []).filter((t) => now - t < WINDOW)
  if (list.length >= max) throw httpError(429, `AI limit reached (${max} requests per hour). Please try again later.`)
  list.push(now)
  hits.set(key, list)
}

setInterval(() => {
  const now = Date.now()
  for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW)) hits.delete(k)
}, WINDOW).unref() // forget people who stopped asking

// Pulls the first JSON object out of a model reply (handles ```json fences / stray prose).
function parseJson(text) {
  const a = text.indexOf('{'),
    b = text.lastIndexOf('}')
  if (a < 0 || b <= a) return null
  try {
    return JSON.parse(text.slice(a, b + 1))
  } catch {
    return null
  }
}

module.exports = { enabled, embed, complete, limit, parseJson }
