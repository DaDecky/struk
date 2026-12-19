const el = (id) => document.getElementById(id)
const tabs = [...document.querySelectorAll('nav button')]
const money = (n) => 'Rp' + n.toLocaleString('id-ID')
const sum = (rows) => rows.reduce((s, r) => s + r.price, 0)
let receipt,
  claim,
  page = 0
const checked = new Set()

function action(fn) {
  return async (event) => {
    el('error').textContent = ''
    try {
      await fn(event)
    } catch (e) {
      el('error').textContent = e.message
    }
  }
}
async function request(route, data) {
  const response = await fetch('/' + route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  const body = await response.json()
  if (!response.ok) throw new Error(body.error)
  return body
}
function element(tag, text) {
  const e = document.createElement(tag)
  e.textContent = text ?? ''
  return e
}
const short = (hash) => hash.slice(0, 10) + '…' + hash.slice(-6)
async function digest(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data))
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
let displayed
async function trace() {
  const doc = displayed
  const row = doc?.rows[el('line').value]
  el('trace').replaceChildren()
  if (!row) return
  const steps = element('ol')
  function step(title, description) {
    const line = element('li')
    line.append(element('b', title), element('small', description))
    steps.append(line)
  }
  let h = await digest(['item:1', row.index, row.serial, row.name, row.price, row.salt])
  step('Hash barang · SHA-256', short(h) + ' dari data baris dan salt')
  for (const [i, sibling] of row.path.entries()) {
    const left = (row.index >> i) & 1
    h = await digest(left ? ['node:1', sibling, h] : ['node:1', h, sibling])
    step('Gabungkan dengan hash ' + (left ? 'kiri' : 'kanan'), short(sibling) + ' → ' + short(h))
  }
  step(h === doc.root ? 'Akar cocok' : 'Akar berbeda', short(doc.root) + ' · Akar pada struk toko')
  if (doc === displayed && row === doc.rows[el('line').value]) el('trace').replaceChildren(steps)
}
el('line').onchange = action(trace)
function display(doc) {
  displayed = doc
  el('guide').hidden = !!doc
  el('packet').hidden = !doc
  el('technical').hidden = !doc?.rows.length
  el('proof').textContent = doc?.rows.length ? JSON.stringify(doc, null, 2) : ''
  el('receipt').replaceChildren()
  el('line').replaceChildren()
  el('trace').replaceChildren()
  if (!doc) return
  el('caption').textContent = page === 1 ? 'Yang akan dilihat bendahara' : 'Bukti yang diterima'
  el('number').textContent = doc.shop + ' · #' + doc.transaction.slice(0, 10)
  doc.rows.forEach((r, i) => {
    const line = element('div')
    line.className = 'pair'
    line.append(element('span', r.name), element('b', money(r.price)))
    el('receipt').append(line)
    el('line').add(new Option(r.index + 1 + '. ' + r.name, i))
  })
  const hidden = doc.count - doc.rows.length
  el('stamp').textContent = !doc.rows.length
    ? 'Centang barang untuk melihat isi pengajuan.'
    : hidden
      ? hidden +
        ' dari ' +
        doc.count +
        ' baris disembunyikan. Nama dan harga baris itu tidak dikirim.'
      : 'Semua barang dan harganya terlihat.'
  action(trace)()
}
function items() {
  return [...el('items').children].map((row) => ({
    name: row.children[0].value.trim(),
    price: Number(row.children[1].value),
  }))
}
function preview() {
  const rows = items()
  el('total').textContent = money(sum(rows))
  el('add').disabled = rows.length >= 256
  display(null)
}
function add(name = '', price = '') {
  const line = element('div')
  line.className = 'row'
  const label = element('input'),
    value = element('input'),
    remove = element('button', '×')
  label.value = name
  label.maxLength = 80
  label.setAttribute('aria-label', 'Nama barang')
  value.type = 'number'
  value.min = 1
  value.max = 1000000000
  value.value = price
  value.setAttribute('aria-label', 'Harga rupiah')
  label.required = value.required = true
  remove.className = 'remove'
  remove.type = 'button'
  remove.setAttribute('aria-label', 'Hapus barang')
  remove.onclick = () => {
    if (el('items').children.length === 1) {
      label.value = value.value = ''
    } else line.remove()
    preview()
  }
  line.append(label, value, remove)
  el('items').append(line)
  preview()
  return label
}
function selection() {
  return { ...receipt, rows: receipt.rows.filter((r) => checked.has(r.index)) }
}
function update() {
  const data = selection()
  el('send').textContent = data.rows.length ? 'Kirim ke bendahara →' : 'Pilih minimal satu barang'
  el('subtotal').textContent = money(sum(data.rows))
  el('send').disabled = el('download').disabled = !data.rows.length
  display(data)
}
function choose() {
  const example =
    receipt.rows[0]?.name === 'Buku tulis' && receipt.rows[2]?.name === 'Tinta printer'
  el('buyer').querySelector('p').textContent = example
    ? 'Untuk contoh seminar, centang buku pertama dan tinta printer. Biarkan belanja pribadi tetap tersembunyi.'
    : 'Centang barang yang ingin diganti biayanya. Nama dan harga barang lain tetap tersembunyi.'
  el('choices').replaceChildren()
  for (const row of receipt.rows) {
    const label = element('label'),
      box = element('input'),
      name = element('span', row.name)
    label.className = 'choice'
    name.append(element('small', 'Baris ' + (row.index + 1) + ' · Seri ' + row.serial.slice(0, 8)))
    box.type = 'checkbox'
    box.checked = checked.has(row.index)
    box.onchange = () => {
      if (box.checked) checked.add(row.index)
      else checked.delete(row.index)
      update()
    }
    label.append(box, name, element('b', money(row.price)))
    el('choices').append(label)
  }
  update()
}
const messages = {
  invalid: 'Bukti tidak valid. Periksa tanda tangan dan isi pengajuan.',
  duplicate:
    'Bukti valid, tetapi ada barang yang sudah diklaim. Tidak ada baris baru yang dicatat.',
  ready: 'Bukti valid. Periksa barang sebelum menyetujui pembayaran.',
  accepted:
    'Klaim tercatat. Untuk menguji penolakan klaim ganda, kembali ke pembeli dan kirim barang yang sama.',
}
let revision = 0
async function review(record = false) {
  const current = ++revision
  el('approve').hidden = true
  el('review').replaceChildren()
  el('result').className = ''
  el('result').textContent = claim
    ? 'Memeriksa bukti…'
    : 'Kirim klaim dari tahap Pembeli atau buka berkas JSON yang sudah diunduh.'
  display(null)
  if (!claim) return
  const { status, total } = await request(record ? 'claim' : 'check', claim)
  if (current !== revision || page !== 2) return
  el('result').className = ['invalid', 'duplicate'].includes(status) ? 'warn' : ''
  el('result').textContent = messages[status]
  if (status === 'invalid') return
  display(claim)
  const checks = element('ol')
  for (const [title, detail] of [
    ['Tanda tangan Ed25519 valid', 'Kunci publik toko mengonfirmasi akar dan data transaksi.'],
    [
      'Jalur Merkle cocok',
      claim.rows.length + ' baris menghasilkan akar yang ditandatangani toko.',
    ],
    [
      status === 'duplicate'
        ? 'Klaim ganda'
        : status === 'accepted'
          ? 'Klaim tercatat'
          : 'Belum pernah diklaim',
      'SQLite memeriksa kombinasi toko dan nomor seri setiap barang.',
    ],
  ]) {
    const item = element('li')
    item.append(element('b', title), element('small', detail))
    checks.append(item)
  }
  const amount = element('div', 'Total pengajuan')
  amount.className = 'total'
  amount.append(element('strong', money(total ?? sum(claim.rows))))
  el('review').append(checks, amount)
  el('approve').hidden = status !== 'ready'
}
async function show(i) {
  page = i
  window.scrollTo(0, 0)
  el('error').textContent = ''
  el('evidence').open = false
  el('back').hidden = tabs[1].disabled = !receipt
  tabs.forEach((btn, j) => {
    if (j === i) btn.setAttribute('aria-current', 'step')
    else btn.removeAttribute('aria-current')
    el(['cash', 'buyer', 'finance'][j]).hidden = j !== i
  })
  if (i === 0) preview()
  if (i === 1) choose()
  if (i === 2) await review()
}
tabs.forEach((btn, i) => (btn.onclick = action(() => show(i))))
el('sale').oninput = preview
el('add').onclick = () => add().focus()
el('sale').onsubmit = action(async (e) => {
  e.preventDefault()
  receipt = await request('issue', { items: items() })
  checked.clear()
  claim = null
  el('notice').textContent = ''
  await show(1)
})
el('send').onclick = action(() => {
  claim = selection()
  return show(2)
})
el('back').onclick = action(() => show(1))
el('approve').onclick = action(() => review(true))
el('again').onclick = action(async () => {
  receipt = await request('reissue', { transaction: receipt.transaction })
  claim = null
  el('notice').textContent = 'Struk diterbitkan ulang dengan salt baru. Nomor barang tetap sama.'
  await show(1)
})
el('download').onclick = () => {
  const a = element('a')
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(selection())], { type: 'application/json' }),
  )
  a.download = 'klaim-' + receipt.transaction.slice(0, 8) + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
el('upload').onchange = action(async (e) => {
  const file = e.target.files[0]
  if (!file) return
  e.target.value = ''
  claim = null
  await review()
  if (file.size > 500000) throw new Error('Berkas terlalu besar.')
  try {
    claim = JSON.parse(await file.text())
  } catch {
    throw new Error('Berkas JSON tidak terbaca.')
  }
  if (!claim) throw new Error('Bukti kosong.')
  await review()
})
for (const [name, price] of [
  ['Buku tulis', 20000],
  ['Buku tulis', 20000],
  ['Tinta printer', 45000],
  ['Sabun', 8000],
])
  add(name, price)
show(0)
