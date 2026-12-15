import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPairSync } from 'node:crypto'
import { sale, issue, valid, signLines, validLines } from '../src/receipt.js'
import { Ledger } from '../src/ledger.js'

const { privateKey, publicKey } = generateKeyPairSync('ed25519')
const other = generateKeyPairSync('ed25519')
const order = (n) =>
  sale(
    'Koperasi',
    Array.from({ length: n }, () => ({ name: 'Buku', price: 20000 })),
  )
const pick = (d, ...idx) => ({ ...d, rows: idx.map((i) => d.rows[i]) })

test('Every position verifies, including the last leaf after padding', () => {
  for (const n of [1, 2, 3, 4, 7, 16, 33, 256]) {
    const d = issue(order(n), privateKey)
    for (let i = 0; i < n; i++) assert(valid(pick(d, i), publicKey))
  }
})
test('Both schemes authenticate the transaction and the selected fields', () => {
  for (const [make, check] of [
    [issue, valid],
    [signLines, validLines],
  ]) {
    const d = make(order(4), privateKey)
    assert(check(pick(d, 0, 3), publicKey))
    assert(!check(d, other.publicKey))
    assert(!check(pick(d), publicKey))
    assert(!check(pick(d, 1, 1), publicKey))
    for (const [k, v] of Object.entries({
      shop: 'Kios',
      transaction: order(1).transaction,
      count: 3,
    }))
      assert(!check({ ...pick(d, 0), [k]: v }, publicKey))
    for (const [k, v] of Object.entries({
      index: 2,
      name: 'Tinta',
      price: 99,
      serial: d.rows[2].serial,
    })) {
      const c = structuredClone(pick(d, 0))
      c.rows[0][k] = v
      assert(!check(c, publicKey))
    }
    assert(!check({ ...d, rows: [d.rows[1], make(order(4), privateKey).rows[0]] }, publicKey))
  }
})
test('A changed salt, sibling or signature invalidates the proof', () => {
  const d = issue(order(3), privateKey)
  for (const change of [
    (c) => (c.rows[0].salt = c.rows[1].salt),
    (c) => c.rows[0].path.reverse(),
    (c) => (c.signature = issue(order(1), privateKey).signature),
  ]) {
    const c = structuredClone(d)
    change(c)
    assert(!valid(c, publicKey))
  }
})
test('Reissued lines remain spent. A rejected batch records nothing.', () => {
  const db = new Ledger(':memory:', publicKey)
  const s = order(3),
    a = issue(s, privateKey),
    b = issue(s, privateKey)
  assert.notEqual(a.root, b.root)
  assert.equal(db.check(pick(a, 0), true).status, 'accepted')
  assert.equal(db.check(pick(b, 1, 0), true).status, 'duplicate')
  assert.equal(db.check(pick(b, 1, 2), true).total, 40000)
  assert.equal(db.check(pick(a, 1)).status, 'duplicate')
  db.close()
})

test('A claim contains no hidden line fields and remains verifiable after export', () => {
  const d = issue(
    sale('Koperasi', [
      { name: 'Buku A', price: 20011 },
      { name: 'Buku B', price: 20012 },
      { name: 'Tinta', price: 45013 },
      { name: 'Sabun', price: 80014 },
    ]),
    privateKey,
  )
  for (let mask = 1; mask < 16; mask++) {
    const keep = d.rows.filter((r) => mask & (1 << r.index))
    const claim = JSON.parse(JSON.stringify({ ...d, rows: keep }))
    assert(valid(claim, publicKey))
    const fields = new Set(Object.values(claim).filter((v) => typeof v !== 'object'))
    for (const r of claim.rows) for (const v of Object.values(r).flat()) fields.add(v)
    for (const r of d.rows.filter((r) => !(mask & (1 << r.index)))) {
      for (const v of [r.serial, r.name, r.salt, r.price]) assert(!fields.has(v))
    }
    assert.equal(claim.count, 4)
    assert.equal(claim.transaction, d.transaction)
  }
})
