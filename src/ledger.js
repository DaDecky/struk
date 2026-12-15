import { DatabaseSync } from 'node:sqlite'
import { valid } from './receipt.js'

export class Ledger {
  constructor(path, publicKey) {
    this.key = publicKey
    this.db = new DatabaseSync(path)
    this.db.exec(`PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS claims(
        shop TEXT NOT NULL, serial TEXT NOT NULL, price INTEGER NOT NULL,
        PRIMARY KEY (shop,serial)
      ) STRICT`)
    this.insert = this.db.prepare('INSERT OR IGNORE INTO claims VALUES (?,?,?)')
    this.exists = this.db.prepare('SELECT 1 FROM claims WHERE shop=? AND serial=?')
  }

  check(doc, record = false) {
    if (!valid(doc, this.key)) return { status: 'invalid' }
    const total = doc.rows.reduce((sum, r) => sum + r.price, 0)
    if (!record) {
      const used = doc.rows.some((r) => this.exists.get(doc.shop, r.serial))
      return used ? { status: 'duplicate' } : { status: 'ready', total }
    }
    this.db.exec('BEGIN IMMEDIATE')
    try {
      for (const r of doc.rows) {
        if (!this.insert.run(doc.shop, r.serial, r.price).changes) {
          this.db.exec('ROLLBACK')
          return { status: 'duplicate' }
        }
      }
      this.db.exec('COMMIT')
      return { status: 'accepted', total }
    } catch (err) {
      this.db.exec('ROLLBACK')
      throw err
    }
  }

  close() {
    this.db.close()
  }
}
