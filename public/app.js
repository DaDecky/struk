const el = (id) => document.getElementById(id)
const money = (n) => 'Rp' + n.toLocaleString('en-US')
const sum = (rows) => rows.reduce((s, r) => s + r.price, 0)
const itemCount = (rows) => rows.length + (rows.length === 1 ? ' item' : ' items')
const example = [
  { name: 'Notebook', price: 20000 },
  { name: 'Notebook', price: 20000 },
  { name: 'Printer ink', price: 45000 },
  { name: 'Soap', price: 8000 },
]
let receipt,
  claim,
  status,
  approvedClaim,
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

function page(id, role = '') {
  for (const screen of ['roles', 'cash', 'inbox', 'sent', 'workspace'])
    el(screen).hidden = screen !== id
  el('home').hidden = !role
  const heading = el(id).querySelector('h1:not([hidden] h1)')
  if (heading) {
    heading.tabIndex = -1
    heading.focus({ preventScroll: true })
  }
  el('role').textContent = role ? ' / ' + role : ''
  el('more').open = false
  el('trial').textContent = ''
  window.scrollTo(0, 0)
}
function workspace() {
  const buyer = status === 'buyer'
  el('buyer').hidden = !buyer
  el('review').hidden = buyer
  el('send').hidden = el('download').hidden = !buyer
  el('import').hidden = buyer
  el('approve').hidden = el('tamper').hidden = status !== 'ready'
  el('retry').hidden = status !== 'accepted'
  el('back').hidden = buyer || claim?.transaction !== receipt?.transaction || !receipt
  el('more').hidden = status === 'invalid'
  page('workspace', buyer ? 'Buyer' : 'Treasurer')
}
el('home').onclick = action(() => page('roles'))
el('cashier').onclick = action(() => {
  if (!el('items').children.length) el('sample').click()
  page('cash', 'Cashier')
})
el('customer').onclick = action(async () => {
  if (!receipt) {
    receipt = await request('issue', { items: example })
    checked.add(0)
    checked.add(2)
    if (!el('items').children.length)
      signed('The sample receipt is signed and ready for the buyer.')
  }
  choose()
})
el('treasurer').onclick = action(() => {
  if (claim) {
    if (claim === approvedClaim) {
      status = 'accepted'
      workspace()
      return renderProof()
    }
    return review(claim)
  }
  page('inbox', 'Treasurer')
})
el('demo').onclick = action(async () => {
  const sample = await request('issue', { items: example })
  await review({ ...sample, rows: [sample.rows[0], sample.rows[2]] })
})
el('open').onclick = () => el('upload').click()
function renderProof() {
  const doc = current()
  const valid = status !== 'invalid'
  const rows = valid ? doc.rows : []
  const preview = status === 'buyer'
  el('amount').hidden = !valid
  el('lines').replaceChildren()
  if (!preview)
    for (const row of rows) {
      const line = element('div')
      line.className = 'between'
      line.append(element('span', row.name), element('b', money(row.price)))
      el('lines').append(line)
    }
  el('subtotal').textContent = money(sum(rows))
  el('count').textContent = preview ? rows.length + ' of ' + doc.count + ' selected' : 'Claim total'
  el('send').disabled = el('inspect').disabled = el('download').disabled = !rows.length
}
function choose() {
  status = 'buyer'
  workspace()
  const sample =
    receipt.rows.length === example.length &&
    receipt.rows.every((r, i) => r.name === example[i].name && r.price === example[i].price)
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
      ? ['Seminar', 'Workshop', 'Seminar', 'Personal'][row.index]
      : 'Line ' + (row.index + 1)
    name.append(element('small', detail + (claimed.has(row.serial) ? ' · Already claimed' : '')))
    label.append(box, name, element('strong', money(row.price)))
    el('choices').append(label)
  }
  renderProof()
}
async function issue(items) {
  receipt = await request('issue', { items })
  checked.clear()
  claimed.clear()
  claim = approvedClaim = null
  signed('Receipt signed. The buyer can now select items.')
}
function signed(note) {
  el('sale').hidden = true
  el('issued').hidden = false
  el('cash').querySelector('h1').textContent = 'Receipt ready'
  el('cash').querySelector('p').textContent =
    itemCount(receipt.rows) + ' · ' + money(sum(receipt.rows))
  el('signed').textContent = note
}
el('newSale').onclick = action(() => {
  el('sale').hidden = false
  el('issued').hidden = true
  el('cash').querySelector('h1').textContent = 'Create a receipt'
  el('cash').querySelector('p').textContent =
    'Signing a new receipt will replace the current purchase.'
})
el('toBuyer').onclick = action(() => choose())
const messages = {
  ready: [
    'Review claim',
    'The store signature and Merkle proofs are valid. No items have been claimed yet.',
  ],
  accepted: ['Claim recorded', 'These items have been approved and cannot be claimed again.'],
  duplicate: [
    'Duplicate claim rejected',
    'The proof is valid, but at least one item was already claimed. No new items were recorded.',
  ],
  invalid: [
    'Invalid proof',
    'Check the original file and the store’s public key. This claim cannot be processed.',
  ],
}
async function review(doc, record = false) {
  const result = await request(record ? 'claim' : 'check', doc)
  claim = doc
  status = result.status
  if (status === 'accepted') {
    approvedClaim = claim
    for (const row of doc.rows) claimed.add(row.serial)
    checked.clear()
  } else approvedClaim = null
  const [title, detail] = messages[status]
  el('title').textContent = title
  workspace()
  el('result').textContent = detail
  el('result').className = ['duplicate', 'invalid'].includes(status) ? 'warning' : 'success'
  renderProof()
}
el('send').onclick = action(() => {
  claim = selection()
  el('sentText').textContent =
    'Sent ' + itemCount(claim.rows) + ' totaling ' + money(sum(claim.rows)) + ' to the treasurer.'
  page('sent', 'Buyer')
})
el('edit').onclick = action(() => {
  claim = null
  choose()
})
el('toReview').onclick = action(() => review(claim))
el('approve').onclick = action(() => review(claim, true))
el('retry').onclick = action(() => review(claim))
el('back').onclick = action(() => {
  if (status === 'accepted' || status === 'duplicate') checked.clear()
  choose()
})
el('again').onclick = action(async () => {
  const old = receipt.root
  receipt = await request('reissue', { transaction: receipt.transaction })
  signed(
    'The Merkle root changed from ' +
      short(old) +
      ' to ' +
      short(receipt.root) +
      '. The serial numbers stayed the same.',
  )
})
el('tamper').onclick = action(async () => {
  const copy = structuredClone(claim)
  const row = copy.rows[0],
    before = row.price
  row.price += before <= 999995000 ? 5000 : -5000
  const result = await request('check', copy)
  el('trial').textContent =
    'Price of ' +
    row.name +
    ' in the copy changed from ' +
    money(before) +
    ' to ' +
    money(row.price) +
    '. ' +
    (result.status === 'invalid'
      ? 'The copy was rejected because the computed root changed.'
      : 'The copy passed verification.') +
    ' The original proof is unchanged.'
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
  step('Item hash · SHA-256', short(h) + ' from the item data and salt')
  for (const [i, sibling] of row.path.entries()) {
    const left = (row.index >> i) & 1
    h = await digest(left ? ['node:1', sibling, h] : ['node:1', h, sibling])
    step(
      left ? 'Combine with left hash' : 'Combine with right hash',
      short(sibling) + ' → ' + short(h),
    )
  }
  step(
    h === doc.root ? 'Matching root' : 'Root mismatch',
    short(doc.root) + ' · Root on the receipt',
  )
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
    'The proof includes the store, transaction ID, line count and selected positions. Other branches appear only as hashes.'
  el('proof').textContent = JSON.stringify(doc, null, 2)
  el('proofDialog').showModal()
  await trace()
})
el('download').onclick = () => {
  const a = element('a')
  const doc = current()
  a.href = URL.createObjectURL(new Blob([JSON.stringify(doc)], { type: 'application/json' }))
  a.download = 'claim-' + doc.transaction.slice(0, 8) + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
el('import').onclick = () => el('upload').click()
el('upload').onchange = action(async (e) => {
  const file = e.target.files[0]
  if (!file) return
  e.target.value = ''
  if (file.size > 500000) throw new Error('The file is too large.')
  let doc
  try {
    doc = JSON.parse(await file.text())
  } catch {
    throw new Error('Choose a valid JSON file.')
  }
  await review(doc)
})
document
  .querySelectorAll('.close')
  .forEach((btn) => (btn.onclick = () => btn.closest('dialog').close()))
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
  label.setAttribute('aria-label', 'Item name')
  value.type = 'number'
  value.min = 1
  value.max = 1000000000
  value.value = price
  value.setAttribute('aria-label', 'Price in rupiah')
  label.required = value.required = true
  remove.className = 'remove'
  remove.type = 'button'
  remove.setAttribute('aria-label', 'Remove item')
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
