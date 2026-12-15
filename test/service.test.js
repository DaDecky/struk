import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test(
  'Two service processes share the claim ledger and issuer key',
  { timeout: 15000 },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'struk-'))
    const children = []
    t.after(async () => {
      for (const child of children)
        if (child.exitCode === null) {
          const done = once(child, 'exit')
          child.kill()
          await done
        }
      rmSync(dir, { recursive: true, force: true })
    })
    async function start() {
      const child = spawn(process.execPath, ['src/server.js'], {
        env: { ...process.env, PORT: '0', STRUK_DATA: dir },
        stdio: ['ignore', 'pipe', 'inherit'],
      })
      children.push(child)
      const [out] = await once(child.stdout, 'data')
      const base = out.toString().trim().split(' ').at(-1)
      return async (endpoint, data) => {
        const res = await fetch(base + '/' + endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        })
        assert.equal(res.status, 200)
        return res.json()
      }
    }
    const a = await start(),
      b = await start()
    const full = await a('issue', {
      items: [
        { name: 'Buku', price: 20000 },
        { name: 'Sabun', price: 8000 },
      ],
    })
    const claim = { ...full, rows: [full.rows[0]] }
    assert(!JSON.stringify(claim).includes('Sabun'))
    assert.equal((await b('check', claim)).total, 20000)
    const pair = await Promise.all([a('claim', claim), b('claim', claim)])
    assert.deepEqual(pair.map((r) => r.status).sort(), ['accepted', 'duplicate'])
    const next = await a('reissue', { transaction: full.transaction })
    assert.equal((await b('claim', next)).status, 'duplicate')
    assert.equal((await a('claim', { ...next, rows: [next.rows[1]] })).status, 'accepted')
  },
)
