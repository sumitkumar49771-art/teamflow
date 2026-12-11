// Thin wrapper around the Anthropic Messages API. Works only when ANTHROPIC_API_KEY is set;
// every caller has a rule-based fallback, so the app never depends on it.
const { httpError } = require('../utils/http')

const enabled = () => !!process.env.ANTHROPIC_API_KEY
const model = () => process.env.AI_MODEL || 'claude-sonnet-5-5'

async function complete({ system, user, maxTokens = 700 }) {
  if (!enabled()) throw httpError(503, 'AI is not configured. Add ANTHROPIC_API_KEY to backend/.env and restart the server.')
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 30000)
  let res
  try {
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', signal: ctl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: model(), max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] }),
    })
  } catch (e) {
    throw httpError(504, e.name === 'AbortError' ? 'AI took too long to answer. Please try again.' : 'Could not reach the AI service.')
  } finally { clearTimeout(timer) }
  if (!res.ok) {
    if (res.status === 401) throw httpError(502, 'The AI key was rejected. Check ANTHROPIC_API_KEY in backend/.env.')
    if (res.status === 429) throw httpError(429, 'The AI service is busy right now. Try again in a minute.')
    throw httpError(502, `AI service error (${res.status}).`)
  }
  const data = await res.json()
  const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim()
  if (!text) throw httpError(502, 'The AI returned an empty answer.')
  return text
}

// Per-user hourly cap so a runaway client can't burn through the API budget.
const hits = new Map(), LIMIT = 20, WINDOW = 36e5
function limit(userId) {
  const now = Date.now(), list = (hits.get(userId) || []).filter((t) => now - t < WINDOW)
  if (list.length >= LIMIT) throw httpError(429, `AI limit reached (${LIMIT} requests per hour). Please try again later.`)
  list.push(now); hits.set(userId, list)
}

// Pulls the first JSON object out of a model reply (handles ```json fences / stray prose).
function parseJson(text) {
  const a = text.indexOf('{'), b = text.lastIndexOf('}')
  if (a < 0 || b <= a) return null
  try { return JSON.parse(text.slice(a, b + 1)) } catch { return null }
}

module.exports = { enabled, complete, limit, parseJson }
