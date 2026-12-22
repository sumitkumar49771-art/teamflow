// Audit Trail: the parts that need no database. Secrets are never logged, old/new values, filters, PDF, and "append-only".
process.env.JWT_SECRET = 'a-long-random-test-secret-0123456789abcdef'
const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const { Types } = require('mongoose')
const { PassThrough } = require('node:stream')
const { redact, clip, safeEmail, diffOf, projectOf } = require('../utils/audit')
const { filterOf, pdf } = require('../controllers/auditController')._test
const AuditLog = require('../models/AuditLog')

describe('secrets are never logged', () => {
  const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJpZCI6IjY1YWJjZGVmMTIzNDU2Nzg5MDEyMzQ1NiJ9.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV'
  it('passwords, tokens, bearer headers, api keys and admin codes are replaced', () => {
    for (const bad of [
      'password=Hunter2!',
      'Password: "my secret pw"',
      `token: ${jwt}`,
      `Authorization: Bearer ${jwt}`,
      'api_key=sk-abc123',
      'ADMIN_CODE=letmein-now',
      jwt,
      'x'.repeat(48),
    ]) {
      const out = clip(`Saved settings ${bad}`)
      assert.ok(out.includes('[hidden]'), bad)
      assert.ok(!/Hunter2|my secret pw|eyJhbGci|sk-abc123|letmein|xxxxxxxxxx/.test(out), out)
    }
  })
  it('normal text is left alone', () => {
    assert.equal(redact('Updated role to Manager for team member'), 'Updated role to Manager for team member')
    assert.equal(redact('Design the home page: status → Done'), 'Design the home page: status → Done')
    assert.equal(redact('Changed password'), 'Changed password')
  })
  it('a password typed into the e-mail box of a failed login is not kept', () => {
    assert.equal(safeEmail('Ada@Test.dev'), 'ada@test.dev')
    assert.equal(safeEmail('My Pass word 123'), '[not an e-mail]')
    assert.equal(safeEmail('hunter2'), '[not an e-mail]')
  })
})

describe('old value and new value', () => {
  const Task = { modelName: 'Task' }
  it('lists only the fields that were sent and really changed', async () => {
    const before = { title: 'API Testing', status: 'To Do', priority: 'High', dueDate: new Date('2026-12-20') }
    const c = await diffOf(Task, before, { status: 'In Progress', priority: 'High', dueDate: '2026-12-20', description: 'not tracked' })
    assert.deepEqual(c, [{ field: 'status', from: 'To Do', to: 'In Progress' }])
  })
  it('shows an empty value as a dash and ignores fields that are not tracked', async () => {
    assert.deepEqual(await diffOf(Task, { dueDate: null }, { dueDate: '2026-12-31', password: 'x' }), [{ field: 'dueDate', from: '—', to: '2026-12-31' }])
    assert.deepEqual(await diffOf({ modelName: 'Unknown' }, { a: 1 }, { a: 2 }), [])
    assert.deepEqual(await diffOf(Task, null, { status: 'Done' }), []) // a creation has no old value
  })
  it('a role change records both sides', async () => {
    assert.deepEqual(await diffOf({ modelName: 'User' }, { role: 'member' }, { role: 'admin' }), [{ field: 'role', from: 'member', to: 'admin' }])
  })
  it('a created project is attached to itself, so its owner sees the row', async () => {
    const id = new Types.ObjectId()
    assert.deepEqual(await projectOf(undefined, null, { project: { _id: id, name: 'AI Innovation' } }, ''), { project: id, projectName: 'AI Innovation' })
  })
})

describe('filters can only narrow what a role may see', () => {
  const me = new Types.ObjectId()
  const scope = { match: { user: me } }
  it('the role scope is always part of the query, whatever the person asks for', () => {
    const f = filterOf({ days: '7', user: String(new Types.ObjectId()), project: 'not-an-id', action: 'Updated Task', q: 'a.b(c' }, scope)
    assert.ok(
      f.$and.some((x) => x.user === me),
      'scope kept'
    )
    assert.ok(f.$and.some((x) => x.action === 'Updated Task'))
    assert.ok(!JSON.stringify(f.$and).includes('not-an-id'), 'a bad id is dropped')
  })
  it('search text is escaped, the date range is one of the allowed ones, @security selects the security actions', () => {
    const f = filterOf({ days: '9999', q: '.*', action: '@security' }, scope)
    const rx = f.$and.find((x) => x.$or).$or[0].userName
    assert.ok(rx.test('.*') && !rx.test('anything'))
    assert.ok(Math.abs(Date.now() - +f.$and[0].at.$gte - 30 * 864e5) < 5000)
    assert.ok(f.$and.some((x) => x.action?.$in?.includes('Failed login') && x.action.$in.includes('Changed Role')))
  })
})

describe('PDF export', () => {
  it('makes a real PDF with the records and the read-only note', async () => {
    const out = new PassThrough(),
      chunks = []
    out.on('data', (c) => chunks.push(c))
    const done = new Promise((r) => out.on('end', r))
    const rows = Array.from({ length: 80 }, (_, i) => ({
      at: new Date(),
      userName: 'Sumit Kumar',
      role: 'admin',
      action: 'Updated Task',
      projectName: 'AI Innovation',
      details: `row ${i}`,
      changes: [{ field: 'status', from: 'To Do', to: 'Done' }],
      ip: '10.0.0.1',
    }))
    pdf(out, rows, { scope: 'Complete system audit', days: 30, capped: false, by: 'Ada' })
    await done
    const buf = Buffer.concat(chunks)
    assert.equal(buf.subarray(0, 5).toString(), '%PDF-')
    assert.ok(buf.length > 3000)
  })
})

describe('the audit log is append-only', () => {
  const blocked = async (fn) => {
    await assert.rejects(Promise.race([fn(), new Promise((_, r) => setTimeout(() => r(new Error('hook did not fire')), 1500))]), /append-only/)
  }
  it('no update or delete goes through', async () => {
    await blocked(() => AuditLog.updateOne({}, { $set: { action: 'x' } }).exec())
    await blocked(() => AuditLog.updateMany({}, { $set: { action: 'x' } }).exec())
    await blocked(() => AuditLog.findOneAndUpdate({}, { action: 'x' }).exec())
    await blocked(() => AuditLog.replaceOne({}, { action: 'x', module: 'y' }).exec())
    await blocked(() => AuditLog.deleteOne({}).exec())
    await blocked(() => AuditLog.deleteMany({}).exec())
    await blocked(() => AuditLog.findOneAndDelete({}).exec())
    await blocked(async () => {
      const d = new AuditLog({ action: 'a', module: 'b' })
      d.isNew = false
      d.markModified('action')
      await d.save()
    })
  })
})
