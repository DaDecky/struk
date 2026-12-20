import { createHash, randomBytes, sign, verify } from 'node:crypto'

const encode = (value) => Buffer.from(JSON.stringify(value))
const digest = (value) => createHash('sha256').update(encode(value)).digest('hex')
const random = () => randomBytes(16).toString('hex')
const id = (value) => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value)
const hash = (value) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
const exact = (obj, keys) => obj && Object.keys(obj).sort().join(' ') === keys
const label = (s) => typeof s === 'string' && s.trim() === s && s.length > 0 && s.length <= 80
const amount = (n) => Number.isSafeInteger(n) && n > 0 && n <= 1_000_000_000
const leaf = (r) => digest(['item:1', r.index, r.serial, r.name, r.price, r.salt])
const pair = (a, b) => digest(['node:1', a, b])
const header = (d) => [d.shop, 'IDR', d.transaction, d.count]
const message = (d) => encode(['receipt:1', ...header(d), d.root])
const individual = (d, r) => encode(['single:1', ...header(d), r.index, r.serial, r.name, r.price])

export function sale(shop, items) {
  if (!label(shop) || !Array.isArray(items) || !items.length || items.length > 256)
    throw new Error('Check the store name and item count (1 to 256).')
  const rows = items.map(({ name, price }, index) => {
    if (!label(name) || !amount(price)) throw new Error('Check the item name and price.')
    return { index, serial: random(), name, price }
  })
  return { shop, transaction: random(), count: rows.length, rows }
}

// A reissue uses the original sale and fresh salts. The transaction and serials stay fixed.
export function issue(order, privateKey) {
  const { rows, ...meta } = order
  const lines = rows.map((r) => ({ ...r, salt: random() }))
  const levels = [lines.map(leaf)]
  const bottom = levels[0]
  while (bottom.length < 2 ** Math.ceil(Math.log2(rows.length)))
    bottom.push(digest(['empty:1', bottom.length]))
  while (levels.at(-1).length > 1) {
    const lower = levels.at(-1),
      upper = []
    for (let i = 0; i < lower.length; i += 2) upper.push(pair(lower[i], lower[i + 1]))
    levels.push(upper)
  }
  const doc = { ...meta, root: levels.at(-1)[0] }
  return {
    ...doc,
    signature: sign(null, message(doc), privateKey).toString('base64'),
    rows: lines.map((r) => ({
      ...r,
      path: levels.slice(0, -1).map((level, i) => level[(r.index >> i) ^ 1]),
    })),
  }
}

function signature(s) {
  if (typeof s !== 'string' || !/^[A-Za-z0-9+/]{86}==$/.test(s)) return null
  const bytes = Buffer.from(s, 'base64')
  return bytes.toString('base64') === s ? bytes : null
}
function validHeader(d) {
  return (
    d &&
    label(d.shop) &&
    id(d.transaction) &&
    Number.isInteger(d.count) &&
    d.count > 0 &&
    d.count <= 256 &&
    Array.isArray(d.rows) &&
    d.rows.length > 0 &&
    d.rows.length <= d.count
  )
}
function validRow(d, r) {
  return (
    r &&
    Number.isInteger(r.index) &&
    r.index >= 0 &&
    r.index < d.count &&
    id(r.serial) &&
    label(r.name) &&
    amount(r.price)
  )
}
function distinct(rows) {
  return (
    new Set(rows.map((r) => r.index)).size === rows.length &&
    new Set(rows.map((r) => r.serial)).size === rows.length
  )
}
export function valid(d, publicKey) {
  if (!validHeader(d) || !exact(d, 'count root rows shop signature transaction') || !hash(d.root))
    return false
  const sig = signature(d.signature)
  if (!sig || !verify(null, message(d), publicKey, sig)) return false
  return (
    d.rows.every((r) => {
      if (
        !validRow(d, r) ||
        !exact(r, 'index name path price salt serial') ||
        !id(r.salt) ||
        !Array.isArray(r.path) ||
        r.path.length !== Math.ceil(Math.log2(d.count))
      )
        return false
      let h = leaf(r)
      for (const [i, other] of r.path.entries()) {
        if (!hash(other)) return false
        h = (r.index >> i) & 1 ? pair(other, h) : pair(h, other)
      }
      return h === d.root
    }) && distinct(d.rows)
  )
}

export function signLines(order, privateKey) {
  return {
    ...order,
    rows: order.rows.map((r) => ({
      ...r,
      signature: sign(null, individual(order, r), privateKey).toString('base64'),
    })),
  }
}
export function validLines(d, publicKey) {
  return (
    validHeader(d) &&
    exact(d, 'count rows shop transaction') &&
    d.rows.every((r) => {
      if (!validRow(d, r) || !exact(r, 'index name price serial signature')) return false
      const sig = signature(r.signature)
      return sig && verify(null, individual(d, r), publicKey, sig)
    }) &&
    distinct(d.rows)
  )
}
