import { generateKeyPairSync, createPrivateKey, createPublicKey } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { Ledger } from './ledger.js'
import { sale, issue } from './receipt.js'

const dir = process.env.STRUK_DATA || '.data'
mkdirSync(dir, { recursive: true, mode: 0o700 })
const keyPath = dir + '/issuer.pem'
try {
  const { privateKey } = generateKeyPairSync('ed25519')
  writeFileSync(keyPath, privateKey.export({ type: 'pkcs8', format: 'pem' }), {
    flag: 'wx',
    mode: 0o600,
  })
} catch (err) {
  if (err.code !== 'EEXIST') throw err
}
const key = createPrivateKey(readFileSync(keyPath))
const db = new Ledger(dir + '/struk.sqlite', createPublicKey(key))
const orders = new Map()
const files = new Map([
  ['/', 'text/html'],
  ['/app.js', 'text/javascript'],
  ['/style.css', 'text/css'],
])
const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; frame-ancestors 'none'; base-uri 'none'",
  )
  const send = (status, data) => {
    res.writeHead(status, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(data))
  }
  const url = req.url
  if (req.method === 'GET' && files.has(url)) {
    const file = url === '/' ? '/index.html' : url
    res.writeHead(200, { 'Content-Type': files.get(url) + '; charset=utf-8' })
    return res.end(readFileSync(new URL('../public' + file, import.meta.url)))
  }
  if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json')
    return send(404, { error: 'Rute tidak tersedia.' })
  if (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host)
    return send(403, { error: 'Asal permintaan tidak sesuai.' })
  try {
    let size = 0
    const chunks = []
    for await (const chunk of req) {
      size += chunk.length
      if (size > 500000) return send(413, { error: 'Berkas terlalu besar.' })
      chunks.push(chunk)
    }
    const data = JSON.parse(Buffer.concat(chunks))
    if (url === '/issue') {
      const order = sale('Koperasi Kampus', data.items)
      if (orders.size >= 100) orders.delete(orders.keys().next().value)
      orders.set(order.transaction, order)
      return send(200, issue(order, key))
    }
    if (url === '/reissue') {
      const order = orders.get(data.transaction)
      if (!order) return send(404, { error: 'Transaksi sudah tidak ada di sesi kasir.' })
      return send(200, issue(order, key))
    }
    if (url === '/check' || url === '/claim') return send(200, db.check(data, url === '/claim'))
    send(404, { error: 'Rute tidak tersedia.' })
  } catch (err) {
    if (err.code?.startsWith('ERR_SQLITE'))
      return send(503, { error: 'Pencatatan gagal. Coba lagi.' })
    send(400, { error: 'Periksa format data, nama barang, dan harga.' })
  }
})
server.listen(Number(process.env.PORT || 3000), '127.0.0.1', () =>
  console.log('Struk berjalan di http://127.0.0.1:' + server.address().port),
)
