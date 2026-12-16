# Latch

**Zero-custody atomic file delivery powered by Nervos CKB Fiber Network (`v0.10.1`) Hold Invoices.**

Independent designers, game artists, developers, and consultants selling digital files directly to remote clients constantly face a two-sided trust standoff: send the file first and risk non-payment, or demand 100% upfront and lose cautious buyers. Marketplaces solve this by taking 5%–20% fees, holding payouts for days, and imposing chargeback risk across emerging markets.

**Latch replaces the escrow middleman with one cryptographic exchange on Fiber Network:**

1. **Client-side sealing:** The creator's browser generates a random 32-byte `preimage` and encrypts the deliverable locally with `AES-256-GCM` (`HKDF-SHA256` key derivation, AAD bound to `deliveryId:payment_hash`). Neither the plaintext file nor the preimage leaves the creator's device.
2. **Fiber Hold Invoice:** Latch calls `new_invoice` with `payment_hash = SHA-256(preimage)` and `hash_algorithm: "sha256"` — omitting `payment_preimage` so Fiber holds incoming HTLCs rather than auto-settling.
3. **Inspect & lock HTLC:** The client opens the unlisted 128-bit delivery URL (`/d/<id>`), inspects the diagonally watermarked preview (or client-parsed ZIP file tree / manifest), downloads the immutable `.latch.enc` ciphertext *before* paying, and locks CKB into a Fiber HTLC (`send_payment` → `Received`).
4. **Atomic settlement & local decryption:** The creator clicks **Release File & Claim CKB** (`settle_invoice`). Fiber claims the held balance onto the creator's channel and simultaneously propagates `payment_preimage` back to the client (`get_payment`). The client's browser verifies `SHA-256(preimage) === payment_hash`, derives the AES-256-GCM key locally, decrypts `.latch.enc`, verifies `SHA-256(plaintext) === plaintext_sha256`, and reveals the unwatermarked deliverable.
5. **Instant decline or timelock refund:** If the creator declines while held, `cancel_invoice` immediately returns `InvoiceCancelled` to unlock the client's channel balance. If the creator disappears, Fiber's bounded `final_expiry_delta` HTLC timelock refunds automatically.

---

## Honest Mode Disclosure (Live `fnn v0.10.1` vs. Hosted Sandbox)

| Capability | Live Fiber Mode (`fnn v0.10.1`) | Hosted Vercel Sandbox |
|---|---|---|
| Client-side `AES-256-GCM` + `HKDF-SHA256` encryption/decryption | **Real (WebCrypto)** | **Real (WebCrypto)** |
| `SHA-256(preimage) === payment_hash` & plaintext integrity checks | **Real** | **Real** |
| Watermarked preview & ZIP central-directory inspection | **Real** | **Real** |
| Hold Invoice HTLC channel locking & settlement (`new_invoice`, `send_payment`, `settle_invoice`, `cancel_invoice`) | **Real `fnn v0.10.1` JSON-RPC on CKB Testnet** | **Simulated per-session Fiber channel** (clearly labeled in UI) |
| Offline preimage unlock from external Fiber wallet | **Real** | **Real** |

Public hosted deployments default to **Fiber Testnet Sandbox** so evaluators can run the entire flow in 60 seconds with zero local setup and per-session isolation (`latch_sid` cookie). Connect local `fnn v0.10.1` nodes at any time using [docs/live-fiber-setup.md](./docs/live-fiber-setup.md).

---

## Quick Start (Local Development)

Requires Node.js 20+.

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Three realistic sample deliverables (*Kora Fintech Brand Identity Sheet*, *Moss Hollow 16×16 RPG Tileset Atlas*, *CKB Multi-Party Lock Script Security Review*) are ready to test immediately, or upload any file up to **2.5 MB**.

### Run Tests, Typecheck, Lint & Production Build

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

### Connect Two Real Fiber `v0.10.1` Testnet Nodes

See [docs/live-fiber-setup.md](./docs/live-fiber-setup.md) or run on Windows PowerShell:

```powershell
.\scripts\setup-fiber-nodes.ps1
# Fund client Testnet address via https://faucet.nervos.org/
.\scripts\open-demo-channel.ps1 -FundingCkb 500
```

Then copy `.env.example` to `.env.local` and set:

```env
FIBER_CREATOR_RPC_URL=http://127.0.0.1:8227
FIBER_PAYER_RPC_URL=http://127.0.0.1:8229
FIBER_CURRENCY=Fibt
LATCH_ALLOW_RUNTIME_RPC=true
```

---

## Security & Trust Model

- **Zero fund custody:** Latch never holds CKB private keys or channel funds.
- **Zero plaintext or preimage at rest:** Plaintext bytes are encrypted in the creator's browser; `DeliveryRecord` stores only ciphertext, IV, and SHA-256 commitments.
- **Unlisted capability links:** Custom deliveries use 128-bit random IDs (`lch_<32hex>`) and are never publicly enumerated by `GET /api/deliveries`.
- **Separate cancel authorization:** Cancelling a custom delivery authenticates via `SHA-256(creatorCancelToken)` stored in the creator's browser and `.latchkey` backup, keeping `payment_preimage` strictly separate.
- **SSRF protection:** Runtime RPC URL overrides (`POST /api/nodes/config`) return `403` unless `LATCH_ALLOW_RUNTIME_RPC=true` is explicitly set locally.

### What Works Today vs. v2 Roadmap

**Working today (MVP):**
- Full client-side WebCrypto sealing, watermarking, ZIP manifest reading, `.latchkey` recovery export/import, and 5-step browser-side verification & decryption.
- Real `nervosnetwork/fiber@v0.10.1` JSON-RPC 2.0 integration (`node_info`, `list_channels`, `new_invoice` sha256 Hold Invoices, `get_invoice`, `send_payment`, `get_payment`, `settle_invoice`, `cancel_invoice`) in both Dual-Node Live and Creator-Only Live modes.
- Per-session isolated Sandbox mode + Upstash Redis / local filesystem / Vercel `/tmp` persistence.

**v2 Roadmap (not yet built):**
- **UDT stablecoin channels (`udt_type_script`)** for USD-denominated Testnet/Mainnet RUSD & USDI invoicing (node `udt_cfg_infos` are already read on `/nodes`).
- **Multi-milestone Hold Invoice chains** (25% draft / 75% final source release linked by sequential preimages).
- **Verifiable encryption / ZK preview proofs** proving ciphertext decrypts to the exact unwatermarked source of a preview without relying on creator reputation.
- **Large-file chunked streaming (>2.5 MB)** via direct-to-object-storage presigned uploads.
