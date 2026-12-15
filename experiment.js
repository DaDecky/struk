import { generateKeyPairSync } from 'node:crypto'
import { cpus, arch, platform, release } from 'node:os'
import assert from 'node:assert/strict'
import { sale, issue, valid, signLines, validLines } from './src/receipt.js'
const { privateKey, publicKey } = generateKeyPairSync('ed25519')
const bytes = (x) => Buffer.byteLength(JSON.stringify(x))
const choose = (d, mask) => ({ ...d, rows: d.rows.filter((_, i) => mask & (1 << i)) })
const items = Array.from({ length: 256 }, (_, i) => ({
  name: 'Item ' + String(i + 1).padStart(3, '0'),
  price: 10000 + i,
}))
const original = sale('Koperasi Kampus', items.slice(0, 4))
const first = issue(original, privateKey)
const second = issue(original, privateKey)
const policies = {
  receipt: (d) => [d.root],
  subset: (d) => [JSON.stringify([d.root, d.rows.map((r) => r.index).sort()])],
  position: (d) => d.rows.map((r) => d.root + '/' + r.index),
  transaction: (d) => d.rows.map((r) => d.transaction + '/' + r.index),
  serial: (d) => d.rows.map((r) => d.shop + '/' + r.serial),
}
const policyResults = []
for (const [scenario, doc] of Object.entries({ same: first, reissued: second })) {
  const sets = Array.from({ length: 15 }, (_, i) => [choose(first, i + 1), choose(doc, i + 1)])
  for (const pair of sets) for (const d of pair) assert(valid(d, publicKey))
  for (const [policy, keys] of Object.entries(policies)) {
    let wrongAccept = 0,
      wrongReject = 0
    for (let a = 1; a < 16; a++)
      for (let b = 1; b < 16; b++) {
        const used = new Set(keys(sets[a - 1][0]))
        const duplicate = keys(sets[b - 1][1]).some((k) => used.has(k))
        if (a & b && !duplicate) wrongAccept++
        if (!(a & b) && duplicate) wrongReject++
      }
    policyResults.push({ scenario, policy, wrongAccept, wrongReject })
  }
}
const warmup = 10,
  rounds = 100
function measure(fn) {
  for (let i = 0; i < warmup; i++) fn()
  const times = []
  for (let i = 0; i < rounds; i++) {
    const start = process.hrtime.bigint()
    fn()
    times.push(Number(process.hrtime.bigint() - start) / 1e6)
  }
  times.sort((a, b) => a - b)
  return { median: (times[49] + times[50]) / 2, p95: times[94] }
}
const costs = []
for (const n of [4, 16, 64, 256]) {
  const order = sale('Koperasi Kampus', items.slice(0, n))
  for (const [scheme, make, check] of [
    ['merkle', issue, valid],
    ['individual', signLines, validLines],
  ]) {
    const doc = make(order, privateKey)
    const issuance = measure(() => make(order, privateKey))
    for (const k of [1, Math.max(2, n / 4), n]) {
      const claim = { ...doc, rows: doc.rows.slice(0, k) }
      assert(check(claim, publicKey))
      const verification = measure(() => check(claim, publicKey))
      costs.push({
        n,
        k,
        scheme,
        receiptBytes: bytes(doc),
        claimBytes: bytes(claim),
        issuance,
        verification,
      })
    }
  }
}
console.log(
  JSON.stringify(
    {
      node: process.version,
      cpu: cpus()[0].model,
      os: [platform(), arch(), release()].join(' '),
      date: new Date(),
      warmup,
      rounds,
      unit: 'ms',
      policyResults,
      costs,
    },
    null,
    2,
  ),
)
