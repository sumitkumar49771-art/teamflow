// HTTP calls made on behalf of an automation. The server must never be usable to reach its own network,
// so private, loopback and link-local addresses (including cloud metadata at 169.254.169.254) are refused.
// The check runs on the address the connection really uses, so a hostname that later points inside cannot slip through.
const net = require('net')
const dns = require('dns')
const http = require('http')
const https = require('https')

const bad = new net.BlockList()
for (const [a, p] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 3],
])
  bad.addSubnet(a, p, 'ipv4')
for (const [a, p] of [
  ['::', 128],
  ['::1', 128],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
  ['64:ff9b::', 96],
  ['64:ff9b:1::', 48],
  ['2002::', 16],
])
  bad.addSubnet(a, p, 'ipv6')
const blocked = (ip) => {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)
  if (mapped) return bad.check(mapped[1], 'ipv4')
  if (/^::ffff:/i.test(ip)) return true // hex form of a mapped address: refuse
  return bad.check(ip, net.isIPv6(ip) ? 'ipv6' : 'ipv4')
}
const DROP = new Set(['host', 'content-length', 'transfer-encoding', 'connection'])

exports.isBlockedAddress = blocked
exports.request = ({ url, method = 'GET', headers = {}, body, timeout = 8000, maxBytes = 20000, allowPrivate = false }) =>
  new Promise((resolve, reject) => {
    let u
    try {
      u = new URL(url)
    } catch {
      return reject(new Error('That is not a valid URL'))
    }
    if (!/^https?:$/.test(u.protocol)) return reject(new Error('Only http and https URLs are allowed'))
    const literal = u.hostname.replace(/^\[|\]$/g, '')
    if (!allowPrivate && net.isIP(literal) && blocked(literal)) return reject(new Error('That address is private, so it is blocked'))
    const h = { 'user-agent': 'TeamFlow-Automation' }
    for (const [k, v] of Object.entries(headers)) if (/^[\w-]+$/.test(k) && !DROP.has(k.toLowerCase())) h[k] = String(v).replace(/[\r\n]+/g, ' ')
    if (body !== undefined) h['content-length'] = Buffer.byteLength(body)
    const lookup = (host, opts, cb) =>
      dns.lookup(host, opts, (err, address, family) => {
        if (err) return cb(err)
        const list = Array.isArray(address) ? address : [{ address, family }]
        if (!allowPrivate && list.some((a) => blocked(a.address))) return cb(new Error('That address is private, so it is blocked'))
        cb(null, address, family)
      })
    const req = (u.protocol === 'https:' ? https : http).request(u, { method, headers: h, lookup }, (res) => {
      const chunks = []
      let size = 0
      res.on('data', (c) => {
        size += c.length
        if (size <= maxBytes) chunks.push(c)
        else res.destroy()
      })
      const done = () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8') })
      res.on('end', done)
      res.on('close', done)
    })
    // the idle timeout below restarts with every byte, so also cap the whole call
    const deadline = setTimeout(() => req.destroy(new Error('The request took too long')), timeout * 2)
    req.on('close', () => clearTimeout(deadline))
    req.setTimeout(timeout, () => req.destroy(new Error('The request took too long (over 8 seconds)')))
    req.on('error', reject)
    req.end(body)
  })
