# Latch — Zero-Custody Atomic File Delivery on Nervos Fiber Network

**Date:** 2026-12-16
**Author:** Emmanuel (Solo Entry — *Show Me the Use Case: Fiber Network Product Hackathon*)
**Submission Deadline:** Friday, 18 December 2026, 23:59 UTC (Saturday, 19 December 2026, 00:59 WAT)
**Target Repo:** `C:\Users\LEOX\.gemini\antigravity\scratch\latch` (brand-new project)

---

## 1. Problem & Intent

Independent designers, game artists, developers, and consultants selling digital deliverables across borders face a recurring trust standoff:

- **Send the file first** and risk the client disappearing without paying (especially on direct Telegram, WhatsApp, or X commissions outside marketplaces).
- **Demand 100% payment upfront** and lose cautious clients who fear receiving low-effort work or getting ghosted.
- **Use legacy marketplaces or escrow brokers** (Upwork, Fiverr, Escrow.com, Payoneer) and forfeit 5%–20% in platform fees, 3–14 day payout holds, chargeback abuse, and regional payout restrictions in emerging markets across Africa and Southeast Asia.

**Latch** removes the middleman completely using **Nervos CKB Fiber Network Hold Invoices**.

1. A creator seals a deliverable locally in their browser with `AES-256-GCM` keyed from a fresh 32-byte random `preimage`.
2. Latch creates a **Fiber Hold Invoice** (`new_invoice` with `payment_hash = SHA-256(preimage)`, **without** revealing `payment_preimage` to the network or server) and publishes only the encrypted ciphertext, a watermarked preview / manifest, and the payment hash.
3. The client inspects the preview, downloads the immutable encrypted `.latch.enc` file first, and locks payment into a Fiber Time-Locked Contract (HTLC) via `send_payment`. The creator's node confirms `status = "Received"` (funds locked on-channel, not yet claimed).
4. The creator clicks **Release File & Claim Payment**, which calls `settle_invoice({ payment_hash, payment_preimage })`. In one indivisible Fiber protocol step:
   - The creator's channel claims the held CKB (or UDT) balance.
   - The Fiber protocol propagates `payment_preimage` back to the client's node (`get_payment` returns `status = "Success"` + `payment_preimage`).
   - The client's browser verifies `SHA-256(payment_preimage) === payment_hash`, derives the `AES-256-GCM` key via `HKDF-SHA256`, decrypts the file locally, verifies the `SHA-256` plaintext commitment, and saves the unwatermarked deliverable.
5. If the creator declines while held, `cancel_invoice` immediately returns `InvoiceCancelled` and unlocks the client's channel funds; if the creator disappears, Fiber's bounded HTLC timelock (`final_expiry_delta`) automatically refunds the client.

**Why Fiber Network (and not L1 CKB, Stripe, or Lightning-only)?**
- Instant off-chain Hold Invoice locking & millisecond settlement with near-zero routing fees (practical even for \$5–\$50 micro-deliverables like game sprites, logos, or code patches).
- Native multi-asset channel support (`udt_type_script`) for stablecoins (RUSD / USDI) and CKB on the same protocol without volatile asset lockups.
- Native `hash_algorithm: "sha256"` support in `fnn v0.10.1`, enabling browser-native WebCrypto verification (`crypto.subtle`) with zero custom WASM dependencies.

---

## 2. Goals, Non-Goals, and Constraints

### Goals
- Ship a **complete, runnable, visually distinct consumer product** built from scratch for this hackathon.
- Support **real `fnn v0.10.1` Hold Invoice JSON-RPC** (`node_info`, `list_channels`, `new_invoice`, `get_invoice`, `send_payment`, `get_payment`, `settle_invoice`, `cancel_invoice`) against two local Fiber Testnet nodes (`Fibt`, public CKB Testnet RPC `https://testnet.ckbapp.dev/` — zero L1 sync required).
- Provide a **publicly hosted Vercel demo** that judges can test end-to-end in under 60 seconds with **100% real client-side WebCrypto encryption/decryption** and a transparently labeled **Fiber Testnet Sandbox** when live `fnn` RPC URLs are not configured.
- Include **3 deterministic, realistic sample deliverables** (visual brand kit, game tileset, technical audit report) so judges never face an empty screen.
- Ship reproducible dual-node `fnn v0.10.1` setup scripts (`docker-compose.fiber.yml` + PowerShell scripts) and a live end-to-end video walkthrough recorded against real Testnet channels.

### Non-Goals (Explicitly Out of MVP Scope)
- **Zero-knowledge verifiable encryption** (proving via ZK-SNARK that ciphertext decrypts to the exact unwatermarked source of a preview without revealing the file). Documented transparently in Security & Roadmap as v2.
- **Arbitration / human dispute courts** — Latch is strictly zero-custody atomic key-for-payment exchange.
- **Hosted custodial wallets or LSP liquidity management** — creators/clients bring their own Fiber node or use the local dual-node test harness; custodial onboarding is out of scope.
- **User accounts, OAuth, or email/password auth** — sessions are capability-based (delivery URL for clients; browser-held 32-byte `preimage` / `.latchkey` file for creators).
- **Large video/multi-GB uploads** — MVP caps uploads at **2.5 MB** raw binary (~3.3 MB base64) per deliverable to stay comfortably within Vercel Hobby's 4.5 MB request limit and Upstash's single-key limits while keeping browser WebCrypto + preview generation instant.
- **UDT / stablecoin invoice issuance** — MVP invoices and channels are strictly **CKB (`Fibt` on Testnet, shannons `BigInt`)**. Any configured `udt_cfg_infos` on a live node are surfaced read-only in `/nodes`, while full RUSD/USDI `udt_type_script` multi-asset channels are documented as v2 roadmap.

### Hard Constraints
- **Solo builder, ~55 hours remaining** until Friday 18 Dec 2026 23:59 UTC.
- **100% brand-new codebase & visual identity** (zero recycled files, tokens, or styling from any prior project).
- **Honest simulation disclosure**: every simulated Fiber RPC step in hosted Sandbox mode must be clearly marked in the UI, README, Quest 2/3 text, and demo video.
- **No unedited AI-generated prose** in CKBoost Quest 2/3 or README.

---

## 3. Architecture Comparison & Chosen Approach

We evaluated three implementation approaches:

| Approach | Summary | Trade-offs |
|---|---|---|
| **A. Hybrid Dual-Mode (Chosen)** | Single Next.js full-stack app with a strict `FiberAdapter` interface: `LiveFnnAdapter` (real `fnn v0.10.1` JSON-RPC) + `SandboxFiberAdapter` (strictly faithful in-app Fiber state machine + live channel balance simulator when no `fnn` RPC is configured). Real WebCrypto `AES-256-GCM` + `SHA-256` runs identically in both modes. | Satisfies BOTH judging realities: judges get an instant zero-install public URL AND we record + ship a reproducible real dual-node `fnn v0.10.1` Testnet demo with identical code paths. |
| **B. Local-Only `fnn` App** | Requires running two local Fiber nodes and opening funded Testnet channels to click anything. | High risk for busy judges evaluating dozens of entries; hosted URL requirement in Quest 3 fails or shows a dead error screen. |
| **C. Browser-Direct RPC Only** | Frontend calls `fnn` directly from browser JS. | Blocked by CORS on default `fnn` setups, exposes RPC ports on public hosts, and fails SSRF/security hygiene. |

**Decision:** **Approach A (Hybrid Dual-Mode)** with server-side RPC proxying on Next.js Route Handlers and strict client-side cryptography so the server **never** sees plaintext files or creator preimages prior to settlement.

---

## 4. Cryptographic Protocol & Security Model

### 4.1 Client-Side Sealing (Creator Browser)
Implemented in a pure isomorphic WebCrypto module (`src/lib/crypto/vault.ts` — works identically in modern browsers and Node 20+ for Vitest unit tests):

1. Generate `deliveryId`: `"lch_" + 32 hex chars` (16 random bytes = 128-bit unlisted capability ID).
2. Generate `preimageBytes`: 32 random bytes via `crypto.getRandomValues`. Hex format: `"0x" + 64 lowercase hex chars`.
   Also generate a separate 32-byte random `creatorCancelToken` (`"0x" + 64 lowercase hex chars`) and compute `cancelTokenHash = "0x" + hex(SHA-256(creatorCancelTokenBytes))` so the creator can authenticate `POST /cancel` without ever sending `preimage` to the server.
3. Compute `paymentHash`:
   ```text
   paymentHash = "0x" + hex(SHA-256(preimageBytes))
   ```
   Passed to Fiber `new_invoice` with `hash_algorithm: "sha256"` (verified supported in `fnn v0.10.1` `HashAlgorithm` enum).
4. Compute `plaintextSha256`:
   ```text
   plaintextSha256 = "0x" + hex(SHA-256(fileBytes))
   ```
5. Derive 256-bit `AES-GCM` key via `HKDF-SHA256`:
   - `IKM`: `preimageBytes` (32 bytes)
   - `salt`: UTF-8 bytes of `deliveryId`
   - `info`: UTF-8 bytes of `"latch-v1-aes256gcm"`
6. Generate 12-byte random `iv` (`base64` encoded in manifest).
7. Encrypt `fileBytes` with `AES-256-GCM`:
   - `additionalData (AAD)`: UTF-8 bytes of `${deliveryId}:${paymentHash}`
   - Produces `ciphertextBytes` (ciphertext + 128-bit GCM auth tag).
8. Generate preview locally in browser:
   - **Image files (`image/png`, `image/jpeg`, `image/webp`, `image/svg+xml`)**: Render onto an offscreen `<canvas>` capped at `1200px` max edge, apply a diagonal repeating watermark (`LATCH PREVIEW — UNPAID — <short paymentHash>`), export as `image/webp` (quality `0.78`, fallback `image/jpeg`).
   - **ZIP archives (`application/zip`, `.zip`)**: Parse central directory header client-side (lightweight pure-TS reader, zero heavy deps) to extract a verified file-tree manifest (paths + uncompressed sizes) without uploading plaintext.
   - **PDF / Markdown / Text / Other binaries**: Generate a clean structural manifest (filename, exact byte length, MIME type, SHA-256 commitment; optional creator-uploaded safe preview image).
9. Upload **only** `{ deliveryId, metadata, paymentHash, cancelTokenHash, plaintextSha256, ivBase64, ciphertextBlob, previewBlob? }` to `POST /api/deliveries`.
10. Persist `{ preimage, creatorCancelToken }` **strictly in Creator's browser `localStorage`** (`latch:keys:<deliveryId>`) and record `deliveryId` in the browser's local delivery index (`latch:known-ids`), offering an explicit 1-click **"Download Recovery Key (.latchkey)"** JSON export (`{ version: 1, deliveryId, paymentHash, preimage, creatorCancelToken }`).

### 4.2 Client-Side Verification & Atomic Decryption (Client Browser)
When `payment_preimage` is learned (automatically via `get_payment` after Creator settles, OR pasted manually by a Client who paid with an external Fiber wallet):

1. **Step 1 — Hash Lock Verification**: Compute `SHA-256(preimageBytes)` in browser; assert exact equality with manifest `paymentHash`. (Abort with error if mismatch.)
2. **Step 2 — Key Derivation**: Derive `AES-256-GCM` key via `HKDF-SHA256(preimageBytes, deliveryId, "latch-v1-aes256gcm")`.
3. **Step 3 — Authenticated Decryption**: Decrypt the downloaded `.latch.enc` bytes using `iv` and `AAD = ${deliveryId}:${paymentHash}`. (GCM tag fails immediately on any tampered byte or wrong key.)
4. **Step 4 — Plaintext Integrity Check**: Compute `SHA-256(decryptedBytes)`; assert exact equality with manifest `plaintextSha256`.
5. **Step 5 — Unwatermarked Reveal & Download**: Render decrypted object URL in-place (for images/PDF/Markdown) and trigger clean browser file save with original filename.

### 4.3 Security Boundaries & Honest Threat Model
- **Zero Fund Custody**: Latch never holds CKB or UDT keys. Funds move exclusively across Fiber payment channels.
- **Zero Plaintext Server Custody**: Plaintext bytes never leave the Creator's browser on upload; the server stores only opaque `AES-256-GCM` ciphertext and the watermarked preview.
- **Preimage Privacy & Capability Authorization**:
  - Custom delivery URLs (`/d/lch_<32hex>`) are **unlisted 128-bit capability links** and are **never** publicly enumerated by `GET /api/deliveries` (the `/deliveries` page passes only the current browser's locally known IDs from `localStorage`).
  - For Creator-created deliveries, the server does not receive `preimage` until the Creator explicitly triggers `POST /api/deliveries/:id/settle`, which forwards `payment_preimage` directly to the Creator's Fiber node `settle_invoice` RPC and does **not** persist the plaintext file.
  - Cancelling a custom delivery (`POST /api/deliveries/:id/cancel`) requires the Creator's `creatorCancelToken` (verified via `SHA-256(creatorCancelToken) === delivery.cancelTokenHash`), keeping `preimage` untouched and preventing unauthorized cancellation by clients or third parties.
  - Once Fiber settles (`Paid` / `Success`), the server **never persists `payment_preimage` at rest** (`DeliveryRecord` remains strictly key-free). When Latch controls a Payer node (`hasPayerNode === true`: Sandbox or Dual-Node Live) and executed the payment, `GET /api/deliveries/[id]` returns `payment_preimage` live from `fiber.getPayment(paymentHash)` so the client browser auto-decrypts immediately. When `hasPayerNode === false` (Creator-Only Live mode) or a buyer paid via an external Fiber wallet, `get_payment` returns `null`, `get_invoice` confirms `Paid`, and `/d/[id]` directs the buyer to paste the `payment_preimage` learned from their own Fiber wallet into the built-in Offline Preimage Unlock panel.
- **SSRF Protection**: Arbitrary runtime RPC URLs are **rejected by default** in production (`LATCH_ALLOW_RUNTIME_RPC` unset). Only server environment variables (`FIBER_CREATOR_RPC_URL`, `FIBER_PAYER_RPC_URL`) are contacted on public deployments. Runtime URL overrides in the `/nodes` console are enabled only when `LATCH_ALLOW_RUNTIME_RPC=true` (local dev / self-hosted Docker).
- **Known Limitation (Documented Openly)**: Client-side watermark previews reduce blind-buying risk, and `plaintextSha256` prevents post-payment swapping, but preventing a malicious creator from encrypting unrelated bytes matching a fake preview requires ZK-verifiable encryption (v2 roadmap). Reputation/attestation + staged milestone Hold Invoices mitigate this practically.

---

## 5. Fiber Network `v0.10.1` JSON-RPC Integration

All RPC payloads match the verified `nervosnetwork/fiber@v0.10.1` schema and Bruno e2e test suite (`tests/bruno/e2e/hold-invoice-cancel-failure` & `invoice-ops`).

### 5.1 Wire Format Conventions
- Endpoint: HTTP POST JSON-RPC 2.0 (`{ "id": "...", "jsonrpc": "2.0", "method": "...", "params": [ { ... } ] }`).
- `Hash256` (`payment_hash`, `payment_preimage`, `channel_id`): `0x`-prefixed 32-byte lowercase hex string.
- `u128` / `u64` / `u32` (`amount`, `expiry`, `final_expiry_delta`, `local_balance`, `offered_tlc_balance`, `received_tlc_balance`): `0x`-prefixed lowercase hex string.
  - `1 CKB = 100,000,000 shannons` (`BigInt` arithmetic everywhere — zero JS `Number` precision loss!).
- `Currency`: `"Fibt"` (Testnet default), `"Fibd"` (Devnet), `"Fibb"` (Mainnet).
- `HashAlgorithm`: `"sha256"`.

### 5.2 Hold Invoice State Machine (Exact `fnn v0.10.1` Behavior)

```text
  Creator calls new_invoice({ payment_hash, hash_algorithm: "sha256", amount, currency, expiry, final_expiry_delta })
         │  (NO payment_preimage -> Fiber marks this as a Hold Invoice)
         ▼
    [ Open ] ──(Creator calls cancel_invoice)──► [ Cancelled ]
         │
         │ Client calls send_payment({ invoice })
         │  - Client get_payment  -> Created -> Inflight
         │  - Client channel      -> offered_tlc_balance += amount
         │  - Creator channel     -> received_tlc_balance += amount
         ▼
   [ Received ]  (HTLC Held On-Channel)
      │     │     │
      │     │     └──(HTLC timelock expires)──► [ Expired ] (Client get_payment: Failed / HoldTlcTimeout)
      │     │
      │     └──(Creator calls cancel_invoice)──► [ Cancelled ] (Client get_payment: Failed / InvoiceCancelled — instant refund!)
      │
      └──(Creator calls settle_invoice({ payment_hash, payment_preimage }))
         │  - Creator channel local_balance += amount; received_tlc_balance -= amount
         │  - Client channel  offered_tlc_balance -= amount; remote_balance += amount
         │  - Client get_payment -> Success + payment_preimage revealed!
         ▼
     [ Paid ] ──► Client browser verifies SHA-256(preimage) & decrypts file locally
```

*(Note: Verified directly against `tests/bruno/e2e/hold-invoice-cancel-failure/09-cancel-invoice.bru` and `10-get-payment-decoded-final-error.bru` in `nervosnetwork/fiber@v0.10.1` that `cancel_invoice` succeeds on a `Received` hold invoice and delivers decoded `InvoiceCancelled` to the payer.)*

### 5.3 Exact Adapter Interface & Topology Modes (`src/lib/fiber/types.ts`)
Latch supports three runtime topologies cleanly through one `FiberAdapter` interface + `FiberCapabilities`:
1. **`sandbox`** (`FIBER_CREATOR_RPC_URL` unset): Per-session (`latch_sid` cookie) simulated Fiber channel state (`hasPayerNode: true`) with real `SHA-256` preimage checks and full JSON-RPC trace logging.
2. **`live` — Dual-Node** (both `FIBER_CREATOR_RPC_URL` and `FIBER_PAYER_RPC_URL` set): Full live 2-node Testnet `fnn v0.10.1` setup (`hasPayerNode: true`) supporting 1-click live `send_payment`, live two-sided channel balances, and automatic `get_payment` preimage reveal.
3. **`live` — Creator-Only** (only `FIBER_CREATOR_RPC_URL` set): Creator node issues real Hold Invoices (`hasPayerNode: false`); `/pay` returns `400`, `/d/[id]` emphasizes external Fiber wallet QR payment + live `get_invoice` polling (`Open` → `Received`) + offline preimage paste unlock, and `/nodes` displays Creator Node live with Client Node marked as external-wallet mode.

```ts
export type FiberMode = "live" | "sandbox";

export interface FiberCapabilities {
  mode: FiberMode;
  hasPayerNode: boolean;
  currency: "Fibt" | "Fibb" | "Fibd";
  allowRuntimeRpc: boolean;
}

export interface FiberAdapter {
  readonly capabilities: FiberCapabilities;
  getNodeInfo(role: "creator" | "payer", sessionId: string): Promise<NodeInfoSummary | null>;
  listChannels(role: "creator" | "payer", sessionId: string): Promise<ChannelSummary[]>;
  createHoldInvoice(input: CreateHoldInvoiceInput, sessionId: string, scopeKey?: string): Promise<HoldInvoiceResult>;
  getInvoice(paymentHash: Hex32, sessionId: string, scopeKey?: string): Promise<InvoiceStateResult>;
  sendPayment(invoiceAddress: string, paymentHash: Hex32, amountShannons: bigint, sessionId: string, scopeKey?: string): Promise<PaymentStateResult>;
  getPayment(paymentHash: Hex32, sessionId: string, scopeKey?: string): Promise<PaymentStateResult | null>;
  settleInvoice(paymentHash: Hex32, paymentPreimage: Hex32, sessionId: string, scopeKey?: string): Promise<void>;
  cancelInvoice(paymentHash: Hex32, sessionId: string, scopeKey?: string): Promise<InvoiceStateResult>;
}
```
*(In `LiveFnnAdapter`, `sessionId` and `scopeKey` are unused because state lives directly on the live `fnn` nodes. In `SandboxFiberAdapter`, `scopeKey` is `"session"` for demo seeds—isolated inside `latch:sbx:<sid>`—and `"global"` for custom `lch_*` deliveries—stored in a shared 7-day key `latch:sbx-inv:<paymentHash>`.)*

Every RPC invocation appends a structured, redacted-safe entry (`timestamp`, `role`, `method`, `mode`, `durationMs`, `requestPreview`, `responsePreview`, `error?`) to the delivery's **RPC Activity Log** so judges can inspect exact JSON-RPC traffic on screen.

### 5.4 `final_expiry_delta` Constraint
Per `fnn v0.10.1` docs, `final_expiry_delta` on Testnet must be between **16 hours** (`57_600_000 ms` = `"0x36ee800"`) and **14 days** (`1_209_600_000 ms`). Latch defaults to **24 hours** (`86_400_000 ms` = `"0x5265c00"`) for `Fibt`/`Fibb` and `"0xDFFA0"` if `Fibd` is selected. Invoice payment `expiry` defaults to **1 hour** (`3600s` = `"0xe10"`), selectable up to 24h.

---

## 6. Data Model, Storage & API Contract

### 6.1 Delivery Record Schema
```ts
export interface DeliveryRecord {
  id: string;                      // "lch_<32hex>" or "demo-brand-kit" | "demo-pixel-tileset" | "demo-security-audit"
  isDemoSeed: boolean;
  title: string;
  description: string;
  creatorName: string;
  filename: string;
  mimeType: string;
  fileSizeBytes: number;
  zipEntries?: Array<{ path: string; sizeBytes: number }>;
  amountCkb: string;               // Decimal string, e.g. "120"
  amountShannons: string;          // Decimal BigInt string, e.g. "12000000000"
  currency: "Fibt" | "Fibb" | "Fibd";
  assetSymbol: "CKB";              // Strictly CKB in MVP; UDT type scripts in v2
  paymentHash: Hex32;
  cancelTokenHash: Hex32;          // SHA-256(creatorCancelToken) for authenticated /cancel
  plaintextSha256: Hex32;
  ivBase64: string;
  invoiceAddress: string;          // BOLT11-style fibt1... string
  expirySeconds: number;
  finalExpiryDeltaMs: number;
  createdAtIso: string;
  fiberMode: FiberMode;
  hasPreviewImage: boolean;
  previewMimeType?: string;
  rpcLog: RpcLogEntry[];
}
```

### 6.2 Persistence Strategy & Sandbox Session Isolation
`DeliveryRepository` (`src/lib/store/repository.ts`) selects its persistence backend deterministically at startup (never crashing with `EROFS` on Vercel):

1. **Upstash Redis REST Backend** (Production Vercel when `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` are set):
   - Zero heavy SDKs — direct `fetch` calls to Upstash REST API.
   - Custom deliveries (`latch:del:<id>` manifest + `latch:blob:<id>` base64 ciphertext + `latch:prev:<id>` base64 preview) stored with a **7-day TTL** (max raw upload 2.5 MB → ~3.3 MB base64, safely inside both Vercel's 4.5 MB body limit and Upstash's 10 MB per-key limit).
   - Sandbox session state (`latch:sbx:<sid>`) stored with a **24-hour TTL**.
2. **Local Filesystem Backend** (Localhost / Docker when `!process.env.VERCEL` and Upstash vars are unset):
   - Persists in `.latch-data/` (`deliveries/<id>.json`, `blobs/<id>.enc`, `previews/<id>.bin`, `sandbox/<sid>.json`).
3. **Ephemeral `/tmp` Fallback** (Only if deployed on `process.env.VERCEL` without Upstash env vars):
   - Writes cleanly to `/tmp/latch-data/` (writable on Vercel Serverless — zero `EROFS` crash) and displays a clear notice on `/nodes` (*"Ephemeral demo storage active — configure Upstash Redis for cross-instance persistence"*).

#### Hybrid Sandbox Session Scoping (`latch_sid` HttpOnly Cookie)
- Every visitor automatically receives an opaque `HttpOnly`, `SameSite=Lax` cookie `latch_sid` (`lchs_<16hex>`).
- **Demo seeds (`demo-brand-kit`, `demo-pixel-tileset`, `demo-security-audit`)** live entirely inside `latch:sbx:<sid>` (`24h` TTL) with isolated session channel balances (`5,000 CKB` Client initial local balance, `1,000 CKB` Creator initial local balance). Concurrent judges never overwrite each other's HTLC states, balances, or resets.
- **Custom Sandbox deliveries (`lch_<32hex>`)** store their shared Hold Invoice & Payment state in a single global key `latch:sbx-inv:<paymentHash>` with a **7-day TTL** matching `latch:del:<id>` (never mutating another browser's `latch:sbx:<sid>` key, eliminating cross-session races and 24h-vs-7d TTL drift). On `/d/lch_*`, the Escrow Channel Meter derives its live `Available / HTLC Held / Settled` split cleanly from the delivery's own `latch:sbx-inv:<paymentHash>` state against a baseline `5,000 CKB / 1,000 CKB` channel so both Creator (Browser A) and Client (Browser B) immediately observe exact synchronized transitions (`Open` → `Received` → `Paid` | `Cancelled`).

#### Deterministic Sample Deliverables & Pre-Built Watermarked Assets
- Three authentic, real deliverables are generated during implementation and committed under `src/lib/demo/assets/` alongside pre-watermarked `.webp` previews (produced offline via a dev-only script `scripts/generate-demo-previews.mjs` using `sharp`, so production serverless runtime requires **zero** native image rasterization dependencies):
  1. **`demo-brand-kit`** — *Kora Fintech Brand Sheet* (`kora-brand-sheet.png` + `kora-brand-sheet-preview.webp`, 120 CKB, generated editorial PNG brand identity sheet).
  2. **`demo-pixel-tileset`** — *Moss Hollow 16×16 RPG Tileset* (`moss-hollow-tileset.png` + `moss-hollow-tileset-preview.webp`, 65 CKB, generated pixel-art sprite atlas PNG).
  3. **`demo-security-audit`** — *CKB Lock Script Review* (`ckb-lock-audit.md`, 250 CKB, structured Markdown audit deliverable with patch diff; rendered via manifest card with no image preview).
- At runtime, `seeds.ts` reads the committed files, computes deterministic `AES-256-GCM` ciphertexts in memory via Node WebCrypto, and streams the committed `*-preview.webp` directly.
- **In Sandbox mode (`mode === "sandbox"`)**: Sample deliveries open directly at `/d/demo-*` using per-session sandbox Hold Invoices, real `AES-256-GCM` encryption, and a **"Reset Demo Delivery"** button so judges can replay both **Settle → Decrypt** and **Cancel → Instant Refund**.
- **In Live mode (`mode === "live"`)**: Static deterministic preimages are **never** used on live Fiber channels. Instead, the Sample Deliveries Bench on `/` offers a 1-click **"Seal Sample on Live Fiber"** button that loads the bundled sample asset into the browser, generates a **fresh random 32-byte `preimage` & `creatorCancelToken` locally**, encrypts it with `AES-256-GCM`, and calls the live Creator `fnn` node `new_invoice` to mint a genuine `lch_<32hex>` Hold Invoice delivery! Visiting `/d/demo-*` directly in Live mode renders an archival notice with a 1-click **"Launch Fresh Live Copy"** button.

### 6.3 Next.js API Route Handlers
- `GET  /api/health` — Returns active `FiberCapabilities` (`mode`, `hasPayerNode`, `currency`, `allowRuntimeRpc`) and active storage backend (`upstash` | `filesystem` | `ephemeral-tmp`).
- `GET  /api/nodes` — Returns Creator & (if `hasPayerNode`) Payer `node_info` (including read-only `udt_cfg_infos`) + `list_channels` for the current `latch_sid` or live `fnn` nodes.
- `POST /api/nodes/config` — Localhost-only (`LATCH_ALLOW_RUNTIME_RPC=true`): updates active Creator/Payer RPC URLs and tests `node_info`. Returns `403` on public production.
- `GET  /api/deliveries?ids=...` — Privacy-preserving list endpoint: returns the 3 session-scoped demo seeds (in Sandbox mode only) PLUS **only** the custom `lch_*` deliveries whose IDs are explicitly passed in `?ids=` (from the browser's `localStorage`). Never enumerates arbitrary third-party deliveries.
- `GET  /api/demo-assets/[slug]` — Streams the raw bundled sample asset (`brand-kit` | `pixel-tileset` | `security-audit`) so Live mode's **"Seal Sample on Live Fiber"** button can encrypt a fresh copy client-side with a new random preimage.
- `POST /api/deliveries` — Accepts JSON payload (`deliveryId`, `ciphertextBase64`, optional `previewBase64`, manifest, `paymentHash`, `cancelTokenHash`, `amountShannons`), enforces strict **2.5 MB** raw binary cap & hex format validation, calls `fiber.createHoldInvoice(...)`, persists ciphertext & manifest, returns `{ delivery }`.
- `GET  /api/deliveries/[id]` — Returns manifest + live `invoiceStatus` (`get_invoice`) + live `paymentState` (`get_payment`, returning `payment_preimage` ONLY once Fiber settles `Paid` / `Success`) + live channel balance snapshot.
- `GET  /api/deliveries/[id]/ciphertext` — Streams raw `.latch.enc` encrypted bytes (`application/octet-stream`, `Content-Disposition: attachment; filename="<id>.latch.enc"`).
- `GET  /api/deliveries/[id]/preview` — Streams watermarked preview image (404 if non-image deliverable).
- `POST /api/deliveries/[id]/pay` — Initiates `fiber.sendPayment(...)` when `hasPayerNode === true` (returns `400` with external-wallet instructions in Creator-Only Live mode).
- `POST /api/deliveries/[id]/settle` — Accepts `{ paymentPreimage }`, validates `SHA-256(paymentPreimage) === delivery.paymentHash` BEFORE calling RPC, invokes `fiber.settleInvoice(paymentHash, paymentPreimage)`, returns updated invoice + payment state.
- `POST /api/deliveries/[id]/cancel` — Requires `{ creatorCancelToken }` verified via `SHA-256(creatorCancelToken) === delivery.cancelTokenHash` for custom deliveries (or Demo Role Switcher flag for Sandbox demo seeds), invokes `fiber.cancelInvoice(paymentHash)`, returns `Cancelled` status and `InvoiceCancelled` payer state.
- `POST /api/deliveries/[id]/reset` — Demo seeds in Sandbox mode only: resets the current `latch_sid` session's invoice & channel state back to `Open`.

---

## 7. Visual Identity & UI Architecture (`unvibe` Craft Standard)

### 7.1 One-Line Definition of Quality
> *Reads like a Swiss cryptographic dispatch manifest and settles like a physical vault latch.*

### 7.2 Palette & Calculated WCAG 2.2 AA Contrast Ratios
Cool archival surfaces, flat color (zero gradients, zero neon dark mode, zero warm beige/amber):

| Token | Hex | Role | Paired Surface | Contrast Ratio |
|---|---|---|---|---|
| `--bg` | `#F4F6F9` | Page ground (cool porcelain) | — | — |
| `--surface` | `#FFFFFF` | Manifest card & desk ground | — | — |
| `--surface-subtle` | `#EBF0F6` | Recessed cipher / RPC well | — | — |
| `--text` | `#0D1520` | Primary archival ink | `#FFFFFF` / `#F4F6F9` | **18.2:1** / **16.7:1** |
| `--text-muted` | `#475569` | Metadata, captions, labels | `#FFFFFF` / `#F4F6F9` / `#EBF0F6` | **7.58:1** / **6.97:1** / **6.45:1** |
| `--line` | `#CBD5E1` | Hairline ledger & input rules | — | — |
| `--accent` | `#0E5A8A` | Primary action & single proof highlight | `#FFFFFF` | **7.18:1** (AA/AAA) |
| `--accent-hover` | `#0A466D` | Primary button hover | `#FFFFFF` | **9.91:1** |
| `--settled` | `#0F6B50` | Verified `Paid` & decrypted checks | `#FFFFFF` | **6.34:1** |
| `--held` | `#1E40AF` | `Received` / HTLC-locked status | `#FFFFFF` | **8.72:1** |
| `--danger` | `#B91C1C` | `Cancelled`, `Failed`, checksum mismatch | `#FFFFFF` | **6.47:1** |

### 7.3 Typography (Zero Banned Grotesque / Overused Serifs)
Self-hosted via `next/font/google` with `display: "swap"`:
- **Display & Headings — `Newsreader`**: Optical editorial serif chosen for its printed customs-manifest clarity and restrained authority.
- **Body & Controls — `Source Sans 3`**: Clean humanist sans chosen for effortless readability at 16–17px and clean tabular form alignment.
- **Hashes, Shannons & RPC — `IBM Plex Mono`**: Technical monospace chosen so 64-char `payment_hash`, `payment_preimage`, and `tabular-nums` shannon balances line up cleanly column-by-column.

### 7.4 Strict Anti-Slop Rules Applied Across Every Screen
- **No eyebrow labels** above headings; headings carry their own meaning.
- **No middot pill chips** (`Fast · Secure · Private`); metadata lives in manifest key-value rows.
- **No gradients, glowing blobs, glassmorphism, or thick 3–6px colored left borders**.
- **No decorative `01 / 02 / 03` marketing cards** (real protocol verification checkpoints in the proof ledger use explicit status icons + timestamps, not giant decorative numbers).
- **One creative highlight motif**: Monospace proof stamp brackets `[ SHA-256 VERIFIED ]` rendered in hairline bordered monospace inline with cryptographic assertions.
- **Restrained primary accent**: `--accent` (`#0E5A8A`) is reserved strictly for the primary CTA on each screen and active nav/focus indicators.
- **Motion**: `150–250ms` opacity/transform transitions (`<= 12px`) when HTLC status shifts from `Open` → `Received` → `Paid`; disabled cleanly under `prefers-reduced-motion: reduce`.
- **Accessibility & Mobile**: All interactive controls >= `44×44px`, visible `:focus-visible` outlines, zero horizontal overflow at `390px` viewport.

### 7.5 Page Inventory & Layout
1. **`/` — Creator Dispatch Desk**:
   - Compact top bar (`Latch` mark, `Dispatch`, `Deliveries`, `Nodes`, honest mode status badge with link to `/nodes`).
   - Editorial header block (2-column asymmetric split): left explains Latch in 2 plain sentences; right shows a compact **Live Channel Meter** (Client Balance / Held HTLC / Creator Balance) from the active Fiber backend.
   - **Seal a New Deliverable** form (drag-and-drop file up to 2.5 MB, title, note, CKB amount, expiry) → client-side encrypts immediately with visible step progress (`Hashing plaintext` → `Deriving AES-256-GCM key` → `Watermarking preview` → `Issuing Fiber Hold Invoice`) → jumps straight to the created delivery `/d/[id]` + prompts creator to save `.latchkey` backup!
   - **Sample Deliveries Bench** (asymmetric 2+1 editorial layout, NOT 3 identical icon cards!): 3 realistic deliverables with preview thumbnails, file sizes, CKB prices, and direct `Open vault` links (in Sandbox mode) or 1-click `Seal Sample on Live Fiber` actions (in Live mode).
2. **`/d/[id]` — Atomic Delivery Vault (Hero Experience)**:
   - Breadcrumb wayfinding (`Deliveries / <title>`) + clear status header (`Open`, `HTLC Held`, `Settled & Decrypted`, `Cancelled`, `Expired`).
   - **Two-column vault workspace**:
     - **Primary Stage (Left ~62%)**:
       - Preview / Decrypted Deliverable frame (watermarked image before settlement; smoothly swaps to crisp unwatermarked original after WebCrypto decryption; or structured manifest + ZIP tree for archives/docs).
       - Action Desk tailored strictly to current Fiber state:
         - `Open`: Hold Invoice string + scannable QR code + **"Download Encrypted File (.latch.enc)"** + primary CTA **"Lock Payment in Fiber HTLC"**.
         - `Received` (HTLC Held): Live held-amount readout + Creator Release Deck (auto-detected if Creator's `preimage` is in local browser vault, OR reachable via **"Switch to Creator Desk (Demo)"** on sample deliveries, OR via `.latchkey` import): primary CTA **"Release File & Claim CKB"** (`settle_invoice`) + secondary **"Decline & Instant Refund"** (`cancel_invoice`).
         - `Paid`: Green verification confirmation + full 5-step cryptographic verification checklist (all computed in-browser!). When `payment_preimage` is returned live from Latch's Payer node (`get_payment`), the browser auto-decrypts and reveals **"Download Original Deliverable"** immediately; in Creator-Only Live / external-wallet payments (`get_payment === null`), `/d/[id]` prompts the buyer to paste the `payment_preimage` from their Fiber wallet into the Offline Preimage Unlock panel below.
         - `Cancelled` / `Expired`: Refund confirmation (`InvoiceCancelled` / `HoldTlcTimeout`) + **"Reset Demo Delivery"** (sandbox seeds only).
       - Collapsible **"Unlock Offline with External Preimage"**: paste any `0x...` preimage learned from an external Fiber wallet (`fnn-cli get_payment`) to decrypt `.latch.enc` entirely client-side with zero server calls.
     - **Cryptographic Proof & Fiber Channel Ledger (Right ~38%)**:
       - Live Channel Balance bar (Client Available vs HTLC Locked vs Creator Available).
       - Manifest Commitments table (`payment_hash`, `plaintext_sha256`, `hash_algorithm: sha256`, `cipher: AES-256-GCM`, `preimage` once revealed).
       - Expandable **Live Fiber JSON-RPC Log** (real request/response entries for `new_invoice`, `send_payment`, `get_invoice`, `settle_invoice`, `cancel_invoice`, `get_payment`).
3. **`/deliveries` — Dispatch Ledger**:
   - Clean manifest table of all deliveries with status filter (`All`, `Open`, `Held`, `Settled`, `Cancelled`), CKB amount (`tabular-nums`), local key badge (`Key in browser` / `Demo key` / `Client view`), and quick actions.
4. **`/nodes` — Fiber Network Node & Channel Console**:
   - Live status cards for Creator Node & Client Node (`version`, `pubkey`, `channel_count`, `peers_count`, active channels table with `local_balance`, `offered_tlc_balance`, `received_tlc_balance`, `state_name`).
   - Localhost RPC override form (shown as read-only explanation on public Vercel; live editable when `LATCH_ALLOW_RUNTIME_RPC=true`).
   - Step-by-step **Run Live Dual-Node Fiber v0.10.1 Locally** guide matching `docker-compose.fiber.yml` and `scripts/setup-fiber-nodes.ps1`.
5. **Custom `404` page** (`src/app/not-found.tsx`): Archival manifest style ("Delivery manifest not found") with clear wayfinding back to `/` and `/deliveries`.

---

## 8. Local Dual-Node `fnn v0.10.1` Verification & Live Demo Plan

To prove Latch runs on **real Nervos CKB Fiber Network `v0.10.1` channels** (not just simulation):

1. Provide `docker-compose.fiber.yml` running two `nervos/fiber:v0.10.1` containers (`fiber-creator` on `127.0.0.1:8227`, `fiber-client` on `127.0.0.1:8229`) configured for **CKB Testnet** (`https://testnet.ckbapp.dev/` — light-client/RPC mode, no full L1 sync needed) plus native Windows binary option via `scripts/setup-fiber-nodes.ps1`.
2. Fund the two generated Testnet CKB addresses from the free official faucet (`https://faucet.nervos.org/`).
3. Run `scripts/open-demo-channel.ps1` to connect `fiber-client` → `fiber-creator` via `connect_peer`, open a real CKB Testnet channel (`open_channel`), and wait until `list_channels` reports `ChannelReady`.
4. Point `.env.local` at `FIBER_CREATOR_RPC_URL=http://127.0.0.1:8227` and `FIBER_PAYER_RPC_URL=http://127.0.0.1:8229` (`LATCH_ALLOW_RUNTIME_RPC=true`).
5. Execute and screen-record one complete live end-to-end journey:
   - Upload a real deliverable → browser encrypts locally → real `new_invoice` Hold Invoice issued by `fiber-creator`.
   - Client inspects watermarked preview, downloads `.latch.enc`, clicks **Lock Payment in Fiber HTLC** → real `send_payment` → live channel bar shows `offered_tlc_balance` & `received_tlc_balance` held!
   - Creator clicks **Release File & Claim CKB** → real `settle_invoice` → `fiber-creator` balance increases, `fiber-client` `get_payment` returns `Success` + `payment_preimage`, and browser decrypts + reveals the crisp original deliverable with all 5 SHA-256/GCM checks green!

---

## 9. Testing & Verification Plan

1. **Automated Unit & Integration Tests (`Vitest`)**:
   - `crypto/vault.test.ts`: round-trip AES-256-GCM encryption/decryption; `SHA-256(preimage) === paymentHash`; wrong preimage fails verification & decryption; tampered ciphertext byte fails GCM auth tag; tampered `deliveryId` / AAD fails decryption; `plaintextSha256` mismatch detection.
   - `crypto/zip-inspect.test.ts`: extracts real ZIP directory entries without corrupting archive bytes.
   - `fiber/hex.test.ts`: exact CKB ↔ shannons `BigInt` hex conversion (`0x`-prefixed, large values, zero/negative validation).
   - `fiber/rpc.test.ts`: verifies exact `fnn v0.10.1` JSON-RPC 2.0 wire payloads (`new_invoice` hold invoice omits `payment_preimage`, sets `hash_algorithm: "sha256"`, `params` array wrapping, `settle_invoice`, `cancel_invoice`, `send_payment`, `get_payment`).
   - `fiber/sandbox.test.ts`: full Hold Invoice lifecycle (`Open` → `Received` → `Paid` with preimage validation; `Open` → `Cancelled`; `Received` → `Cancelled` returning `InvoiceCancelled` + restoring channel balance; invalid preimage rejected on settle).
2. **Type-Check, Lint & Production Build**:
   - `npx tsc --noEmit`, `npm run lint`, `npm run build` all passing cleanly with zero errors.
3. **Live Browser & Visual Audit (`unvibe` Checklist)**:
   - Test both desktop (`1440px`) and mobile (`390px`) viewports end-to-end: Create custom delivery, pay & settle sample delivery, test cancel-refund path, test offline preimage unlock, verify zero console/hydration errors and zero horizontal scroll.
4. **Live `fnn v0.10.1` Testnet Smoke Test**:
   - Verify real `node_info`, `list_channels`, `new_invoice`, `send_payment`, `get_invoice`, `settle_invoice`, and `get_payment` against local `fnn v0.10.1` nodes before recording the walkthrough video.

---

## 10. CKBoost Hackathon Deliverables Plan

- **Quest 1 (Registration)**: Emmanuel registers on CKBoost with Telegram/Email + CKB wallet + claims Testnet CKB from `faucet.nervos.org`.
- **Quest 2 (15-Field Project Details)**: Grounded, human-written answers covering real cross-border digital-freelance unit economics (Nigeria, Indonesia, SEA/Africa emerging-market creators), concrete bottom-up TAM/SAM/SOM, honest comparison against Upwork/Escrow.com/L1 escrow, zero-custody regulatory posture, live Fiber Hold Invoice architecture, and short user-validation feedback from 2–3 real freelance creators tested with the live Vercel link.
- **Quest 3 (Final Submission)**:
  - 2–3 sentence crisp pitch
  - External link to 90–120s walkthrough demo video (real `fnn v0.10.1` live channel journey + honest hosted sandbox overview)
  - Public Vercel demo URL + clear 60-second judge testing guide
  - Public GitHub repo (`emmyanzx/latch`) with tested, human-written `README.md` clearly stating what works today vs. v2 roadmap.
