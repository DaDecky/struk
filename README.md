# Struk

Struk is a local demonstration of partial expense claims. A shop signs a Merkle root with Ed25519. The buyer shares selected receipt lines and their authentication paths. The reviewer checks the signature and records each accepted line once in SQLite.

## Run

Use Node.js 24.2 or newer with built-in SQLite. Tested on Node.js 26.14.0. No dependency installation or build step is needed.

```sh
npm start
```

Open [127.0.0.1:3000](http://127.0.0.1:3000). The interface uses Indonesian labels.

1. Start with the signed sample receipt. The seminar book and printer ink are selected for a total of Rp65.000. Change the selection to update the total. Only checked lines reach the reviewer. The expense labels are local hints and are not included in the proof.
2. Expand **Detail bukti dan opsi lain** and choose **Cara verifikasi** to follow a Merkle path or inspect the JSON. Choose **Unduh bukti** to save it and **Buka bukti JSON** to verify an existing file.
3. Choose **Kirim ke bendahara**. Under **Detail bukti dan opsi lain**, use **Coba ubah harga** to check a modified copy without changing the original claim.
4. Choose **Setujui dan catat**, then **Uji klaim ganda**. The proof still verifies, but the ledger rejects the second submission. Use **Pilih barang lain** to claim the second book.

**Buat struk** opens the cashier form. **Terbitkan ulang struk** keeps the transaction and serial numbers while changing the salts. Reloading the page creates a new sample purchase.

The app generates its issuer key and database under `.data/`. Keep this directory private. Choose another directory with `STRUK_DATA` or another port with `PORT`. To run a fresh demonstration, start the app with an empty data directory. The issuer retains the last 100 sales in memory for reissuance. After restart, previously exported proofs still verify with the same key and the ledger retains accepted claims.

## Tests and measurements

```sh
npm test
node experiment.js > results.json
```

The tests cover proof validation, repeated submissions, transaction rollback and two local processes sharing one ledger. The experiment enumerates 225 ordered pairs of claims for each policy and issuance scenario. It also measures issuance and verification of signed Merkle roots and individual Ed25519 signatures. Each operation runs 10 warmups and 100 timed samples. Sizes are bytes of compact UTF-8 JSON. Timing excludes HTTP and SQLite.

## Scope

This is a single-merchant simulator. The local server plays both the issuer and reviewer. Anyone with access to its checkout can issue sample receipts. Use synthetic data only and keep the server on loopback.

The proof discloses the merchant, transaction identifier, line count, selected positions and line details. A shared transaction identifier allows correlation. Serial numbers must stay stable across reissues. All reviewers must share one ledger. The application does not verify who paid, whether an expense qualifies, or whether an item was returned.
