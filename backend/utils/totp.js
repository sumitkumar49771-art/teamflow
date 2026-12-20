// Two-factor codes (TOTP, RFC 6238): the 6 digits an authenticator app (Google Authenticator, Microsoft Authenticator, Authy ...) shows every 30 seconds.
// No extra package: HMAC-SHA1 from Node's own crypto. The secret is stored encrypted (AES-256-GCM, key derived from JWT_SECRET).
const crypto = require('crypto')
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

const b32encode = (buf) => {
  let bits = 0, val = 0, out = ''
  for (const b of buf) { val = (val << 8) | b; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5 } val &= (1 << bits) - 1 }
  return bits ? out + B32[(val << (5 - bits)) & 31] : out
}
const b32decode = (s) => {
  let bits = 0, val = 0; const out = []
  for (const c of String(s).replace(/=+$/, '').toUpperCase()) { const i = B32.indexOf(c); if (i < 0) continue; val = (val << 5) | i; bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8 } val &= (1 << bits) - 1 }
  return Buffer.from(out)
}
const hotp = (secret, counter) => {
  const buf = Buffer.alloc(8); buf.writeBigUInt64BE(BigInt(counter))
  const h = crypto.createHmac('sha1', b32decode(secret)).update(buf).digest(), o = h[19] & 15
  return String((((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1e6).padStart(6, '0')
}
exports.newSecret = () => b32encode(crypto.randomBytes(20))
exports.otpauth = (email, secret) => `otpauth://totp/${encodeURIComponent(`TeamFlow:${email}`)}?secret=${secret}&issuer=TeamFlow&algorithm=SHA1&digits=6&period=30`
// returns the time step that matched (a number > lastStep), or 0. A step already used once is refused, so a code cannot be replayed.
exports.verify = (secret, code, lastStep = 0, now = Date.now()) => {
  const c = String(code || '').replace(/\s/g, '')
  if (!/^\d{6}$/.test(c)) return 0
  const step = Math.floor(now / 30000)
  for (const d of [0, -1, 1]) { // 30 s of clock drift either way
    const s = step + d
    if (s > (lastStep || 0) && crypto.timingSafeEqual(Buffer.from(hotp(secret, s)), Buffer.from(c))) return s
  }
  return 0
}
// ---- the secret at rest ----
const key = () => crypto.createHash('sha256').update(`totp|${process.env.JWT_SECRET}`).digest()
exports.seal = (plain) => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key(), iv); const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]); return [iv, c.getAuthTag(), enc].map((b) => b.toString('base64')).join('.') }
exports.open = (sealed) => { const [iv, tag, enc] = String(sealed).split('.').map((x) => Buffer.from(x, 'base64')); const d = crypto.createDecipheriv('aes-256-gcm', key(), iv); d.setAuthTag(tag); return Buffer.concat([d.update(enc), d.final()]).toString('utf8') }
// ---- one-time recovery codes (for a lost phone): only their sha256 is stored ----
exports.hashCode = (c) => crypto.createHash('sha256').update(String(c).toLowerCase().replace(/[\s-]/g, '')).digest('hex')
exports.newRecoveryCodes = (n = 8) => Array.from({ length: n }, () => { const h = crypto.randomBytes(5).toString('hex'); return `${h.slice(0, 5)}-${h.slice(5)}` })
exports._b32 = { encode: b32encode, decode: b32decode }
exports.codeAt = (secret, now = Date.now()) => hotp(secret, Math.floor(now / 30000)) // used by the tests
