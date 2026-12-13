// npm run pack   ->  makes ../teamflow-lite.zip with ONLY the source code (a few hundred KB instead of 100+ MB).
// It leaves out everything that can be rebuilt (node_modules, dist, caches) and everything secret (.env files).
// Options:  --with-git   also include the .git folder (your full history; fine after you ran the history clean-up in docs/SLIM-REPO.md)
//           --out path   write the zip somewhere else
// Needs only Node 18+. No extra packages.
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateRawSync } from 'node:zlib'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const withGit = args.includes('--with-git')
const outArg = args.indexOf('--out')
const out = resolve(outArg > -1 ? args[outArg + 1] : join(root, '..', 'teamflow-lite.zip'))
const top = basename(root)

const DROP_DIRS = new Set(['node_modules', 'dist', 'build', '.cache', '.vite', '.turbo', 'coverage', '.idea', '.vscode'])
const secret = (n) => n === '.env' || (n.startsWith('.env.') && n !== '.env.example')
const skippedSecrets = []
// true = leave this path out of the zip
const skip = (rel, isDir) => {
  const parts = rel.split('/'); const name = parts[parts.length - 1]
  if (parts[0] === '.git') return !withGit
  if (parts[0] === top) return true                            // an old duplicate copy of the project inside itself (teamflow/teamflow)
  if (parts.some((p) => DROP_DIRS.has(p))) return !(parts.length === 1 && !isDir)
  if (!isDir && secret(name)) { skippedSecrets.push(rel); return true }
  if (!isDir && /\.(zip|log|exe|tgz|7z|rar)$/i.test(name)) return true
  if (!isDir && parts.length === 1 && /^conflict.*\.txt$/i.test(name)) return true // personal notes
  if (name === '.DS_Store' || name === 'Thumbs.db') return true
  return false
}

const walk = (dir, list) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const rel = relative(root, join(dir, e.name)).split(sep).join('/')
    if (skip(rel, e.isDirectory())) continue
    if (e.isDirectory()) walk(join(dir, e.name), list); else if (e.isFile()) list.push(rel)
  }
}
let files = []
try { // when git is there, it knows exactly which files belong to the project (it respects .gitignore)
  if (!existsSync(join(root, '.git'))) throw new Error('no git')
  files = execFileSync('git', ['-C', root, 'ls-files', '-co', '--exclude-standard', '-z'], { maxBuffer: 1 << 28 }).toString('utf8').split('\0').filter(Boolean).filter((f) => !skip(f, false) && existsSync(join(root, f)))
  if (withGit) walk(join(root, '.git'), files = files.concat([]))
} catch { files = []; walk(root, files) }
if (withGit && !files.some((f) => f.startsWith('.git/'))) walk(join(root, '.git'), files) // git missing: still take the folder
files = [...new Set(files)].sort()

// ---- a minimal zip writer (deflate) ----
const T = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc32 = (buf) => { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = T[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
const d = new Date(); const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1); const dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
const parts = []; const central = []; let offset = 0; let raw = 0; const sizes = []
for (const rel of files) {
  const data = readFileSync(join(root, rel)); raw += data.length; sizes.push([rel, data.length])
  const name = Buffer.from(`${top}/${rel}`, 'utf8'); const crc = crc32(data)
  const packed = data.length > 64 ? deflateRawSync(data, { level: 9 }) : data
  const method = packed === data ? 0 : 8
  const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(method, 8)
  lh.writeUInt16LE(dosTime, 10); lh.writeUInt16LE(dosDate, 12); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(packed.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(name.length, 26)
  const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE((3 << 8) | 20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(method, 10)
  ch.writeUInt16LE(dosTime, 12); ch.writeUInt16LE(dosDate, 14); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(packed.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(name.length, 28)
  ch.writeUInt32LE(((0o100644 << 16) >>> 0), 38); ch.writeUInt32LE(offset, 42)
  parts.push(lh, name, packed); central.push(Buffer.concat([ch, name])); offset += lh.length + name.length + packed.length
}
const cd = Buffer.concat(central); const end = Buffer.alloc(22)
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16)
writeFileSync(out, Buffer.concat([...parts, cd, end]))

const kb = (n) => (n / 1024).toFixed(n > 1048576 ? 0 : 1)
console.log(`\nPacked ${files.length} files (${kb(raw)} KB of source) into ${kb(statSync(out).size)} KB:\n  ${out}`)
console.log('Biggest files:', sizes.sort((a, b) => b[1] - a[1]).slice(0, 4).map(([f, n]) => `${f} (${kb(n)} KB)`).join(', '))
if (skippedSecrets.length) console.log(`Left out on purpose (secrets): ${skippedSecrets.join(', ')}`)
if (!withGit) console.log('Left out: .git, node_modules, dist.  On the other computer run: npm install  (and  cd backend && npm install)')
