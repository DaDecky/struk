# Struk

Struk is a local demonstration of partial expense claims. A shop signs a Merkle root with Ed25519. The buyer shares selected receipt lines and their authentication paths. The reviewer checks the signature and records each accepted line once in SQLite.

## Run

Use Node.js 24.2 or newer with built-in SQLite. Tested on Node.js 26.14.0. No dependency installation or build step is needed.

```sh
npm start
```

Open [127.0.0.1:3000](http://127.0.0.1:3000). The interface uses English labels and displays amounts in Indonesian rupiah (IDR).

1. **Cashier** signs the example purchase or a custom receipt. Use **Reissue receipt** to issue it again with new salts and the same serial numbers.
2. **Buyer** selects the first book and printer ink for Rp65,000. Choose **Send to treasurer** to share the selected lines, or open **Proof details** to download the JSON. The expense labels stay on the buyer screen.
3. **Treasurer** verifies the submitted claim or a JSON file. Open **Proof details** to inspect a Merkle path or try a price change on a copy. Choose **Approve and record**, then **Test duplicate claim** to see the ledger reject the same proof.

Use **Switch roles** to switch roles in the same tab. You can also start directly as a buyer with a sample receipt or as a reviewer with a sample claim. Roles simulate a handoff on one device. They do not enforce access control. Reloading clears the page state but keeps recorded claims.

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
