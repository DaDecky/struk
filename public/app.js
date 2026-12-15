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
function display(rows, doc, note) {
  el('caption').textContent = ['Pratinjau kasir', 'Struk pembeli', 'Bukti pengajuan'][page]
  el('number').textContent = doc
    ? '#' + doc.transaction.slice(0, 12).toUpperCase()
    : 'Harga akhir · IDR'
  el('receipt').replaceChildren()
  for (const r of [...rows, { name: 'Total', price: sum(rows) }]) {
    const line = element('div')
    line.className = 'pair'
    line.append(element('span', r.name || 'Barang'), element('span', money(r.price)))
    el('receipt').append(line)
  }
  el('stamp').textContent = note
  el('evidence').hidden = !doc
  el('proof').textContent = doc ? JSON.stringify(doc, null, 2) : ''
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
  display(rows, null, rows.length + ' baris belanja')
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
  el('subtotal').textContent = money(sum(data.rows))
  el('send').disabled = el('download').disabled = !data.rows.length
  display(receipt.rows, data, data.rows.length + ' dari ' + receipt.count + ' baris dipilih')
}
function choose() {
  el('choices').replaceChildren()
  for (const row of receipt.rows) {
    const label = element('label'),
      box = element('input'),
      name = element('span', row.name)
    label.className = 'choice'
    name.append(element('small', 'No. ' + row.serial.slice(0, 8)))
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
  ready: 'Tanda tangan dan jalur Merkle valid. Semua barang masih bisa diklaim.',
  accepted: 'Klaim disetujui. Semua barang terpilih sudah tercatat.',
}
let revision = 0
async function review(record = false) {
  const current = ++revision
  el('approve').hidden = true
  el('review').replaceChildren()
  el('result').textContent = ''
  display([], null, 'Belum ada bukti terverifikasi')
  if (!claim) return
  const { status, total } = await request(record ? 'claim' : 'check', claim)
  if (current !== revision || page !== 2) return
  el('result').className = ['invalid', 'duplicate'].includes(status) ? 'warn' : ''
  el('result').textContent = messages[status]
  if (status === 'invalid') return
  display(claim.rows, claim, 'Tanda tangan valid · Ed25519')
  el('review').textContent = claim.rows.length + ' baris • ' + money(total ?? sum(claim.rows))
  el('approve').hidden = status !== 'ready'
}
async function show(i) {
  page = i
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
