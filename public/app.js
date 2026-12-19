const el = (id) => document.getElementById(id)
const money = (n) => 'Rp' + n.toLocaleString('id-ID')
const sum = (rows) => rows.reduce((s, r) => s + r.price, 0)
const example = [
  { name: 'Buku tulis', price: 20000 },
  { name: 'Buku tulis', price: 20000 },
  { name: 'Tinta printer', price: 45000 },
  { name: 'Sabun', price: 8000 },
]
const paths = {
  plus: 'M12 5v14M5 12h14',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  upload: 'M12 15V3m-5 5 5-5 5 5M4 16v4h16v-4',
  eye: 'M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
  shield: 'M12 2 3.5 5v6Q4 18 12 22q8-4 8.5-11V5zM8 12l3 3 5-6',
  tree: 'M9 2h6v6H9zM2 16h6v6H2zM16 16h6v6h-6zM12 8v4m-7 4v-4h14v4',
  flask: 'M9 3h6m-5 0v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M7 15h10',
  check: 'M5 12l5 5L20 6',
  cross: 'M6 6l12 12M18 6 6 18',
}
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(svg.namespaceURI, 'path')
  path.setAttribute('d', paths[name])
  svg.append(path)
  return svg
}
document.querySelectorAll('[data-icon]').forEach((i) => i.replaceWith(icon(i.dataset.icon)))
let receipt,
  claim,
  status,
  busy = false
const checked = new Set()
const claimed = new Set()
const short = (hash) => hash.slice(0, 10) + '…' + hash.slice(-6)
function action(fn) {
  return async (event) => {
    event?.preventDefault()
    if (busy) return
    busy = true
    el('error').hidden = true
    document.body.setAttribute('aria-busy', 'true')
    try {
      await fn(event)
    } catch (e) {
      const box = el('error')
      ;(document.querySelector('dialog[open]') || document.body).append(box)
      box.firstElementChild.textContent = e.message
      box.hidden = false
      el('loading').textContent = 'Siapkan struk dengan tombol Buat struk atau buka bukti JSON.'
    } finally {
      busy = false
      document.body.removeAttribute('aria-busy')
    }
  }
}
el('error').lastElementChild.onclick = () => (el('error').hidden = true)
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
async function digest(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data))
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
const selection = () => ({ ...receipt, rows: receipt.rows.filter((r) => checked.has(r.index)) })
const current = () => (status === 'buyer' ? selection() : claim)

function showStep(index) {
  el('loading').hidden = true
  el('workspace').hidden = false
  document.querySelectorAll('.steps li').forEach((li, i) => {
    li.className = i < index ? 'done' : ''
    if (i === index) li.setAttribute('aria-current', 'step')
    else li.removeAttribute('aria-current')
  })
  el('buyer').hidden = index !== 0
  el('review').hidden = index === 0
  el('send').hidden = index !== 0
  el('again').hidden = index !== 0
  el('back').hidden = index !== 1 || claim.transaction !== receipt?.transaction
  el('approve').hidden = index !== 1
  el('next').hidden = index !== 2
  el('retry').hidden = status !== 'accepted'
  el('trial').textContent = ''
  window.scrollTo(0, 0)
}
function renderProof() {
  const doc = current()
  const valid = status !== 'invalid'
  const rows = valid ? doc.rows : []
  const preview = status === 'buyer'
  el('caption').textContent = preview ? 'Yang dilihat bendahara' : 'Bukti pengajuan'
  el('shop').textContent = valid ? doc.shop : 'Bukti tidak valid'
  el('number').textContent = valid
    ? '#' + doc.transaction.slice(0, 10).toUpperCase()
    : 'Data tidak ditampilkan'
  el('lines').replaceChildren()
  for (const row of rows) {
    const line = element('div')
    line.className = 'between'
    line.append(element('span', row.name), element('b', money(row.price)))
    el('lines').append(line)
  }
  if (!rows.length)
    el('lines').append(
      element('p', valid ? 'Centang barang untuk mulai.' : 'Periksa kembali berkas yang dipilih.'),
    )
  el('subtotal').textContent = valid ? money(sum(rows)) : '-'
  el('jump').textContent = preview ? 'Lihat bukti · ' + money(sum(rows)) : 'Lihat pengajuan'
  el('jump').hidden = !rows.length || !['buyer', 'ready'].includes(status)
  el('stamp').textContent = preview ? 'Ditandatangani toko' : 'Tanda tangan valid'
  document.querySelector('.seal').hidden = !valid
  const hidden = valid ? doc.count - rows.length : 0
  el('privacy').textContent = !valid
    ? 'Bukti ini tidak dapat disetujui.'
    : !rows.length
      ? 'Belum ada barang yang dibagikan.'
      : hidden
        ? hidden + ' dari ' + doc.count + ' baris disembunyikan. Nama dan harganya tidak dikirim.'
        : 'Semua barang dan harga terlihat oleh bendahara.'
  el('send').disabled = el('inspect').disabled = el('download').disabled = !rows.length
  el('count').textContent = rows.length + ' dari ' + (valid ? doc.count : 0) + ' dipilih'
  el('toggle').textContent = rows.length ? 'Hapus pilihan' : 'Pilih semua'
}
function choose(note = '') {
  status = 'buyer'
  showStep(0)
  const sample =
    receipt.rows.length === example.length &&
    receipt.rows.every((r, i) => r.name === example[i].name && r.price === example[i].price)
  el('intro').textContent = sample
    ? 'Centang belanja untuk seminar. Lihat apa yang diterima bendahara saat kamu mengubah pilihan.'
    : 'Centang barang yang ingin diganti biayanya. Hanya rincian barang pilihan yang dibagikan.'
  el('notice').textContent = note
  el('choices').replaceChildren()
  for (const row of receipt.rows) {
    const label = element('label'),
      box = element('input'),
      name = element('b', row.name)
    box.type = 'checkbox'
    box.checked = checked.has(row.index)
    box.onchange = () => {
      if (box.checked) checked.add(row.index)
      else checked.delete(row.index)
      renderProof()
    }
    const detail = sample
      ? ['Seminar', 'Pelatihan', 'Seminar', 'Pribadi'][row.index]
      : 'Baris ' + (row.index + 1)
    name.append(element('small', detail + (claimed.has(row.serial) ? ' · Sudah diklaim' : '')))
    const art = element('span')
    art.className = 'art ' + (sample ? ['book', 'book coral', 'ink', 'soap'][row.index] : 'item')
    art.setAttribute('aria-hidden', 'true')
    art.append(element('i'))
    label.append(box, art, name, element('strong', money(row.price)))
    el('choices').append(label)
  }
  renderProof()
}
async function issue(items, isDemo = false) {
  receipt = await request('issue', { items })
  checked.clear()
  claimed.clear()
  if (isDemo) {
    checked.add(0)
    checked.add(2)
  }
  el('cash').close()
  choose()
}
const messages = {
  ready: [
    'Periksa klaim',
    'Cocokkan barang di bukti dengan kebutuhan kegiatan sebelum menyetujui klaim.',
  ],
  accepted: [
    'Klaim tercatat',
    'Coba kirim bukti yang sama lewat tombol “Uji klaim ganda”, atau pilih barang lain dari struk ini.',
  ],
  duplicate: [
    'Klaim ganda ditolak',
    'Sedikitnya satu barang sudah diklaim. Tidak ada barang baru yang dicatat.',
  ],
  invalid: [
    'Bukti tidak valid',
    'Isi berkas, jalur Merkle, atau tanda tangan tidak sesuai. Pilih berkas asli untuk mencoba lagi.',
  ],
}
async function review(doc, record = false) {
  const result = await request(record ? 'claim' : 'check', doc)
  claim = doc
  status = result.status
  if (status === 'accepted') {
    for (const row of doc.rows) claimed.add(row.serial)
  }
  showStep(status === 'ready' ? 1 : 2)
  const [title, detail] = messages[status]
  el('title').textContent = title
  el('result').textContent =
    status === 'accepted' && doc.transaction !== receipt?.transaction
      ? 'Coba kirim bukti yang sama lewat tombol “Uji klaim ganda”.'
      : detail
  el('checks').replaceChildren()
  const entries =
    status === 'invalid'
      ? [['Pemeriksaan gagal', 'Bukti tidak bisa diverifikasi.', true]]
      : [
          [
            'Tanda tangan toko valid',
            'Ed25519 memeriksa akar Merkle dan data transaksi dengan kunci publik toko.',
          ],
          [
            'Harga dan nama barang cocok',
            'Jalur Merkle untuk ' +
              doc.rows.length +
              ' barang menghasilkan akar yang sama dengan struk toko.',
          ],
          status === 'duplicate'
            ? [
                'Barang sudah diklaim',
                'Nomor seri dari toko ini sudah ada dalam riwayat klaim.',
                true,
              ]
            : status === 'accepted'
              ? [
                  'Klaim tersimpan',
                  money(result.total) + ' dicatat untuk ' + doc.rows.length + ' barang.',
                ]
              : ['Belum pernah diklaim', 'Nomor seri tiap barang belum tercatat untuk toko ini.'],
        ]
  for (const [title, description, failed] of entries) {
    const line = element('div'),
      text = element('b', title)
    if (failed) line.className = 'failed'
    text.append(element('small', description))
    line.append(icon(failed ? 'cross' : 'check'), text)
    el('checks').append(line)
  }
  el('tamper').hidden = status !== 'ready'
  el('next').textContent =
    claim?.transaction === receipt?.transaction ? 'Pilih barang lain' : 'Kembali ke struk'
  renderProof()
}
const panel = document.querySelector('aside')
new IntersectionObserver(
  ([entry]) => {
    el('jump').classList.toggle(
      'visible',
      !entry.isIntersecting && entry.boundingClientRect.top > 0,
    )
  },
  { rootMargin: '0px 0px -95px' },
).observe(el('subtotal'))
el('jump').onclick = () => panel.scrollIntoView({ block: 'start' })
el('toggle').onclick = () => {
  const select = !checked.size
  checked.clear()
  for (const [index, box] of el('choices').querySelectorAll('input').entries()) {
    box.checked = select
    if (select) checked.add(receipt.rows[index].index)
  }
  renderProof()
}
el('send').onclick = action(() => review(selection()))
el('approve').onclick = action(() => review(claim, true))
el('retry').onclick = action(() => review(claim))
el('back').onclick = () => choose()
el('next').onclick = action(() => {
  if (!receipt) return issue(example, true)
  checked.clear()
  choose()
})
el('again').onclick = action(async () => {
  const old = receipt.root
  receipt = await request('reissue', { transaction: receipt.transaction })
  choose(
    'Akar berubah dari ' +
      short(old) +
      ' menjadi ' +
      short(receipt.root) +
      '. Nomor seri tetap, jadi klaim lama masih terdeteksi.',
  )
})
el('tamper').onclick = action(async () => {
  const copy = structuredClone(claim)
  const row = copy.rows[0],
    before = row.price
  row.price += before <= 999995000 ? 5000 : -5000
  const result = await request('check', copy)
  el('trial').textContent =
    'Harga ' +
    row.name +
    ' di salinan diubah dari ' +
    money(before) +
    ' menjadi ' +
    money(row.price) +
    '. ' +
    (result.status === 'invalid'
      ? 'Salinan ditolak karena akar hasil perhitungan berubah.'
      : 'Salinan lolos pemeriksaan.') +
    ' Bukti asli tetap utuh.'
})
async function trace() {
  const doc = claimForTrace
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
  if (doc === claimForTrace && row === doc.rows[el('line').value])
    el('trace').replaceChildren(steps)
}
el('line').onchange = action(trace)
let claimForTrace
el('inspect').onclick = action(async () => {
  const doc = current()
  claimForTrace = doc
  el('line').replaceChildren()
  doc.rows.forEach((r, i) => el('line').add(new Option(r.index + 1 + '. ' + r.name, i)))
  el('evidence').open = false
  el('metadata').textContent =
    'Bukti menyertakan toko, nomor transaksi, jumlah baris dan posisi barang pilihan. Untuk cabang lain, bendahara hanya menerima hash.'
  el('proof').textContent = JSON.stringify(doc, null, 2)
  el('proofDialog').showModal()
  await trace()
})
el('download').onclick = () => {
  const a = element('a')
  const doc = current()
  a.href = URL.createObjectURL(new Blob([JSON.stringify(doc)], { type: 'application/json' }))
  a.download = 'klaim-' + doc.transaction.slice(0, 8) + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
el('import').onclick = () => el('upload').click()
el('upload').onchange = action(async (e) => {
  const file = e.target.files[0]
  if (!file) return
  e.target.value = ''
  if (file.size > 500000) throw new Error('Berkas terlalu besar.')
  let doc
  try {
    doc = JSON.parse(await file.text())
  } catch {
    throw new Error('Pilih berkas JSON yang dapat dibaca.')
  }
  await review(doc)
})
document
  .querySelectorAll('.close')
  .forEach((btn) => (btn.onclick = () => btn.closest('dialog').close()))
el('create').onclick = () => {
  if (!el('items').children.length) add()
  el('cash').showModal()
  el('items').querySelector('input').focus()
}
el('sample').onclick = () => {
  el('items').replaceChildren()
  for (const row of example) add(row.name, row.price)
}
el('sale').oninput = preview
el('add').onclick = () => add().focus()
el('sale').onsubmit = action(() => issue(items()))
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
action(() => issue(example, true))()
