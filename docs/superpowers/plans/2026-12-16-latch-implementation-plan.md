# Latch Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build **Latch**, a brand-new, zero-custody atomic file-delivery web application powered by Nervos CKB Fiber Network (`fnn v0.10.1`) Hold Invoices, client-side WebCrypto `AES-256-GCM` encryption, and hybrid Live / Sandbox execution.

**Architecture:** Next.js 15 App Router full-stack TypeScript app with strictly separated layers: (1) pure isomorphic WebCrypto vault (`src/lib/crypto/`) that keeps plaintext files and creator preimages off the server; (2) unified `FiberAdapter` (`src/lib/fiber/`) switching cleanly between real `fnn v0.10.1` JSON-RPC 2.0 (`LiveFnnAdapter`, supporting both Dual-Node and Creator-Only modes) and a session-isolated + globally shareable `SandboxFiberAdapter`; (3) pluggable `DeliveryRepository` (`UpstashRedisStore` → `FileSystemStore` → `/tmp` fallback) backed by 13 Next.js Route Handlers and 4 editorial archival-vault pages following every `unvibe` craft standard.

**Tech Stack:** Next.js 15 (App Router), React 19, TypeScript 5, Tailwind CSS v4, WebCrypto (`crypto.subtle`), `qrcode`, `lucide-react`, `sharp` (dev-only asset build script), Vitest, Docker Compose (`nervos/fiber:v0.10.1`), PowerShell 5.1 helper scripts.

**Spec:** `C:\Users\LEOX\.gemini\antigravity\scratch\latch\docs\superpowers\specs\2026-12-16-latch-design.md`

## Global Constraints

- **Project location & isolation:** Brand-new repo at `C:\Users\LEOX\.gemini\antigravity\scratch\latch`; zero files, styles, or code copied from any prior project.
- **Platform:** Windows PowerShell 5.1 compatible commands (`;` instead of `&&`), Node 20+ / 26.1.0, zero native runtime binary dependencies on Vercel Serverless.
- **Fiber protocol accuracy (`v0.10.1`):** JSON-RPC 2.0 `params: [ { ... } ]` array wrapper; `0x`-prefixed lowercase hex for all `Hash256`, `u128`, `u64`, `u32`; `hash_algorithm: "sha256"`; hold invoices pass `payment_hash` WITHOUT `payment_preimage`; `final_expiry_delta` defaults to `"0x5265c00"` (24h, within 16h–14d) on `Fibt`/`Fibb` and `"0xDFFA0"` on `Fibd`; strictly CKB (`1 CKB = 10^8 shannons`, `BigInt` only).
- **Security & privacy:** Max raw upload `2.5 MB` (`2_621_440` bytes); plaintext and `preimage` never stored at rest on server; unlisted 128-bit IDs (`lch_<32hex>`) never globally enumerated; `POST /cancel` authenticated via `SHA-256(creatorCancelToken)`; `POST /api/nodes/config` returns `403` unless `LATCH_ALLOW_RUNTIME_RPC=true`.
- **Visual craft (`unvibe`):** Cool porcelain/slate tokens (`#F4F6F9`, `#FFFFFF`, `#EBF0F6`, `#0D1520`, `#475569`, `#CBD5E1`, `#0E5A8A`, `#0A466D`, `#0F6B50`, `#1E40AF`, `#B91C1C`); fonts `Newsreader`, `Source Sans 3`, `IBM Plex Mono` (`display: "swap"`); zero gradients, zero eyebrows, zero middot pills, zero thick left borders, zero decorative `01/02/03` numbering, zero hype copy ("Unlock the power of", "Seamless", "Revolutionise"); all tap targets >= `44×44px`; zero horizontal scroll at `390px`; `prefers-reduced-motion` honored.
- **Honest simulation disclosure:** Hosted Sandbox mode must always display a clear label (`Fiber Testnet Sandbox — Simulated Channel · Real AES-256-GCM Crypto`) and never hide simulation.

## Review Focus

1. **Oversized or malformed file uploads (`> 2.5 MB` or invalid `paymentHash` / `ivBase64`):** `POST /api/deliveries` must reject with `413` (size) or `400` (malformed hex/base64) before calling Fiber RPC or writing to storage — pinned in Task 5 tests.
2. **Fractional/negative/overflow CKB inputs (e.g., `"-5"`, `"0"`, `"0.000000001"` > 8 decimals, `"1000000000"`):** `ckbToShannons` must reject non-positive or >8-decimal values cleanly without floating-point drift — pinned in Task 3 tests.
3. **Cross-device custom Sandbox delivery isolation vs. Demo seed collision:** Two sessions (`sid_A`, `sid_B`) must never collide on `demo-brand-kit`, while `sid_B` paying `sid_A`'s custom `lch_*` delivery must make `Received` → `Paid` visible to both sessions — pinned in Task 3 & Task 5 tests.
4. **Tampered ciphertext or corrupted ZIP / non-ZIP file uploaded with `.zip` extension:** Decryption must fail explicitly on any 1-bit ciphertext/AAD flip and report integrity failure, and ZIP inspection must fall back cleanly to a generic binary manifest without throwing — pinned in Task 2 tests.
5. **Vercel read-only filesystem (`VERCEL=1` without Upstash env vars) & Creator-Only Live mode (`hasPayerNode: false`):** Repository must write to `/tmp/latch-data` instead of `.latch-data/` when `VERCEL=1`, and `POST /pay` must return `400` with external-wallet instructions when `hasPayerNode === false` — pinned in Task 4 & Task 5 tests.

---

## File Map

```text
C:\Users\LEOX\.gemini\antigravity\scratch\latch\
├── package.json, tsconfig.json, next.config.ts, vitest.config.ts, .env.example, .gitignore
├── docker-compose.fiber.yml, fiber/{creator.yml,client.yml}
├── scripts/{generate-demo-assets.mjs,setup-fiber-nodes.ps1,open-demo-channel.ps1}
├── docs/live-fiber-setup.md, README.md
└── src/
    ├── app/
    │   ├── layout.tsx, globals.css, not-found.tsx
    │   ├── page.tsx                            # Creator Dispatch Desk (/)
    │   ├── deliveries/page.tsx                 # Creator Dispatch Ledger (/deliveries)
    │   ├── nodes/page.tsx                      # Fiber Node & Channel Console (/nodes)
    │   ├── d/[id]/page.tsx                     # Atomic Delivery Vault (/d/[id])
    │   └── api/
    │       ├── health/route.ts
    │       ├── nodes/{route.ts,config/route.ts}
    │       ├── demo-assets/[slug]/route.ts
    │       └── deliveries/
    │           ├── route.ts
    │           └── [id]/{route.ts,ciphertext/route.ts,preview/route.ts,pay/route.ts,settle/route.ts,cancel/route.ts,reset/route.ts}
    ├── components/
    │   ├── AppHeader.tsx, ChannelMeter.tsx, ProofStamp.tsx
    │   ├── SealDeliveryForm.tsx, SampleDeliveriesBench.tsx
    │   ├── DeliveryVaultClient.tsx, OfflinePreimagePanel.tsx, RpcTranscript.tsx
    │   ├── DeliveriesLedgerClient.tsx, NodesConsoleClient.tsx
    └── lib/
        ├── crypto/{vault.ts,zip-inspect.ts,watermark.ts,browser-keys.ts}
        ├── fiber/{types.ts,hex.ts,rpc.ts,live-adapter.ts,sandbox-adapter.ts}
        ├── store/{types.ts,repository.ts}
        ├── demo/{seeds.ts,assets/{kora-brand-sheet.png,kora-brand-sheet-preview.webp,moss-hollow-tileset.png,moss-hollow-tileset-preview.webp,ckb-lock-audit.md}}
        ├── session.ts, runtime.ts
```

---

### Task 1: Project Scaffold, Visual Tokens & `unvibe` App Shell

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `postcss.config.mjs`, `.env.example`, `.gitignore`
- Create: `src/app/globals.css`, `src/app/layout.tsx`, `src/app/not-found.tsx`, `src/components/AppHeader.tsx`, `src/components/ProofStamp.tsx`
- Test: `tests/ui/tokens.test.ts`

**Interfaces:**
- Produces: Next.js 15 + Vitest workspace; CSS tokens (`--bg`, `--surface`, `--surface-subtle`, `--text`, `--text-muted`, `--line`, `--accent`, `--accent-hover`, `--settled`, `--held`, `--danger`); `<AppHeader mode hasPayerNode />`; `<ProofStamp label tone />` (`[ SHA-256 VERIFIED ]` hairline monospace motif).

- [ ] **Step 1: Initialize repo & install dependencies**
  Create `C:\Users\LEOX\.gemini\antigravity\scratch\latch` (`git init`), write `package.json` with Next 15, React 19, TypeScript 5, Tailwind v4 (`@tailwindcss/postcss`), `qrcode`, `@types/qrcode`, `lucide-react`, `vitest`, `@vitejs/plugin-react`, `sharp` (devDependency), and run `npm install`.
- [ ] **Step 2: Write failing token & `unvibe` guard test (`tests/ui/tokens.test.ts`)**
  Assert `src/app/globals.css` defines all 11 semantic color tokens from Spec §7.2, includes `@media (prefers-reduced-motion: reduce)`, contains zero `linear-gradient` / `radial-gradient`, and `src/app/layout.tsx` loads `Newsreader`, `Source_Sans_3`, and `IBM_Plex_Mono`.
- [ ] **Step 3: Run test to verify failure**
  Run: `npx vitest run tests/ui/tokens.test.ts` — Expected: FAIL (files missing).
- [ ] **Step 4: Implement `globals.css`, `layout.tsx`, `not-found.tsx`, `AppHeader.tsx`, `ProofStamp.tsx`, `.env.example`, `.gitignore`**
  Follow Spec §7.2–7.4 verbatim: cool porcelain ground, flat surfaces, crisp `4px`/`8px` radii, `44×44px` minimum interactive targets, visible `:focus-visible` ring, zero eyebrows/gradients/middot pills.
- [ ] **Step 5: Run tests & commit**
  Run: `npx vitest run tests/ui/tokens.test.ts` — Expected: PASS. Commit `chore: scaffold Latch Next.js 15 app and archival visual tokens`.

---

### Task 2: Isomorphic Cryptographic Vault, ZIP Inspector & Client Key Store

**Files:**
- Create: `src/lib/crypto/vault.ts`, `src/lib/crypto/zip-inspect.ts`, `src/lib/crypto/watermark.ts`, `src/lib/crypto/browser-keys.ts`
- Test: `tests/crypto/vault.test.ts`, `tests/crypto/zip-inspect.test.ts`

**Interfaces:**
- Produces:
  - `vault.ts`: `generateDeliveryCredentials(): Promise<DeliveryCredentials>` (returns `{ deliveryId, preimage, paymentHash, creatorCancelToken, cancelTokenHash }`), `computeSha256Hex(bytes: Uint8Array): Promise<Hex32>`, `verifyPreimageMatchesHash(preimage: string, paymentHash: string): Promise<boolean>`, `sealFile(input: { deliveryId: string; preimage: Hex32; paymentHash: Hex32; plaintext: Uint8Array }): Promise<SealedPayload>`, `unsealFile(input: { deliveryId: string; preimage: Hex32; paymentHash: Hex32; ivBase64: string; ciphertext: Uint8Array; expectedPlaintextSha256: Hex32 }): Promise<UnsealResult>`, `serializeRecoveryKey(cred: RecoveryKeyFile): string`, `parseRecoveryKey(raw: string): RecoveryKeyFile`.
  - `zip-inspect.ts`: `inspectZipEntries(bytes: Uint8Array): Array<{ path: string; sizeBytes: number }> | undefined`.
  - `watermark.ts`: `createWatermarkedPreview(file: File, paymentHash: Hex32): Promise<{ previewBase64: string; mimeType: string } | null>`.
  - `browser-keys.ts`: `saveCreatorKey(id, key)`, `loadCreatorKey(id)`, `recordKnownDeliveryId(id)`, `getKnownDeliveryIds()`.

- [ ] **Step 1: Write failing tests (`tests/crypto/vault.test.ts` and `tests/crypto/zip-inspect.test.ts`)**
  Test cases:
  1. `generateDeliveryCredentials()` produces `"lch_" + 32 hex`, 32-byte `0x`-prefixed `preimage`, `SHA-256(preimage) === paymentHash`, distinct `creatorCancelToken` with `SHA-256(creatorCancelToken) === cancelTokenHash`.
  2. `sealFile()` + `unsealFile()` round-trips arbitrary binary bytes and returns all 5 verification booleans `true`.
  3. Wrong `preimage` fails `verifyPreimageMatchesHash` and throws typed `LatchCryptoError("PREIMAGE_MISMATCH")`.
  4. Single flipped bit in `ciphertext` throws `LatchCryptoError("DECRYPT_FAILED")` (GCM auth tag failure).
  5. Mismatched `deliveryId` (AAD tamper) throws `LatchCryptoError("DECRYPT_FAILED")`.
  6. Mismatched `expectedPlaintextSha256` throws `LatchCryptoError("PLAINTEXT_HASH_MISMATCH")`.
  7. `serializeRecoveryKey` / `parseRecoveryKey` round-trips `{ version: 1, deliveryId, paymentHash, preimage, creatorCancelToken }` and rejects malformed JSON.
  8. `inspectZipEntries` parses a valid minimal uncompressed ZIP buffer (returning file paths + sizes) and returns `undefined` (never throws) on random/corrupted non-ZIP bytes (Review Focus #4).
- [ ] **Step 2: Run tests to verify failure**
  Run: `npx vitest run tests/crypto/` — Expected: FAIL.
- [ ] **Step 3: Implement `vault.ts`, `zip-inspect.ts`, `watermark.ts`, `browser-keys.ts`**
  Use native `globalThis.crypto.subtle` with `HKDF` (`SHA-256`, salt = UTF-8 `deliveryId`, info = `"latch-v1-aes256gcm"`) and `AES-GCM` (12-byte IV, AAD = `${deliveryId}:${paymentHash}`).
- [ ] **Step 4: Run tests & commit**
  Run: `npx vitest run tests/crypto/` — Expected: PASS. Commit `feat(crypto): add client-side AES-256-GCM vault, ZIP inspector, and watermark helper`.

---

### Task 3: Fiber `v0.10.1` Hex Math, JSON-RPC Client, Live Adapter & Hybrid Sandbox Adapter

**Files:**
- Create: `src/lib/fiber/types.ts`, `src/lib/fiber/hex.ts`, `src/lib/fiber/rpc.ts`, `src/lib/fiber/live-adapter.ts`, `src/lib/fiber/sandbox-adapter.ts`
- Test: `tests/fiber/hex.test.ts`, `tests/fiber/rpc.test.ts`, `tests/fiber/sandbox.test.ts`

**Interfaces:**
- Consumes: `computeSha256Hex`, `verifyPreimageMatchesHash` from `src/lib/crypto/vault.ts`.
- Produces: `FiberAdapter`, `FiberCapabilities`, `FiberMode`, `CkbInvoiceStatus`, `PaymentStatus`, `ChannelSummary`, `NodeInfoSummary`, `RpcLogEntry`, `ckbToShannons`, `shannonsToCkb`, `bigintToHex`, `hexToBigint`, `isHex32`, `FiberRpcClient`, `LiveFnnAdapter`, `SandboxFiberAdapter`, `SandboxStateStore` interface.

- [ ] **Step 1: Write failing tests (`tests/fiber/hex.test.ts`, `tests/fiber/rpc.test.ts`, `tests/fiber/sandbox.test.ts`)**
  Test cases:
  1. `hex.test.ts`: `"120"` → `12000000000n` → `"0x2cb417800"`; `"0.25"` → `25000000n`; rejects `"0"`, `"-5"`, `"abc"`, `"0.000000001"` (>8 decimals) (Review Focus #2).
  2. `rpc.test.ts` (mocked `fetch`):
     - `createHoldInvoice` posts `{ jsonrpc: "2.0", method: "new_invoice", params: [{ amount: "0x...", currency: "Fibt", description, payment_hash, hash_algorithm: "sha256", expiry: "0x...", final_expiry_delta: "0x5265c00" }] }` and **omits `payment_preimage`**.
     - `settleInvoice` posts `method: "settle_invoice"` with `{ payment_hash, payment_preimage }`.
     - `cancelInvoice` posts `method: "cancel_invoice"` with `{ payment_hash }`.
     - `sendPayment` posts `method: "send_payment"` with `{ invoice }`.
     - `LiveFnnAdapter` with `payerRpcUrl: null` exposes `capabilities.hasPayerNode === false`, returns `null` for `getNodeInfo("payer")` and `getPayment`, and throws `PayerNodeUnavailableError` on `sendPayment`.
  3. `sandbox.test.ts`:
     - Full Hold Invoice lifecycle: `createHoldInvoice` (`Open`) → `sendPayment` (`Received` + `Inflight`, client `offered_tlc_balance === amount`, creator `received_tlc_balance === amount`) → `settleInvoice` (`Paid` + `Success` + `payment_preimage` returned, balances updated).
     - Invalid preimage on `settleInvoice` throws error and leaves invoice `Received`.
     - `cancelInvoice` while `Received` flips invoice to `Cancelled`, flips payment to `Failed` with `failed_error: "InvoiceCancelled"`, and restores client `local_balance` immediately.
     - Session isolation: `sid_A` paying a `"session"`-scoped invoice does not mutate `sid_B`'s balances or invoice status, whereas `"global"`-scoped custom invoice state is visible to both `sid_A` and `sid_B` (Review Focus #3).
- [ ] **Step 2: Run tests to verify failure**
  Run: `npx vitest run tests/fiber/` — Expected: FAIL.
- [ ] **Step 3: Implement `types.ts`, `hex.ts`, `rpc.ts`, `live-adapter.ts`, `sandbox-adapter.ts`**
  Enforce `final_expiry_delta` default `"0x5265c00"` (`Fibt`/`Fibb`) vs `"0xDFFA0"` (`Fibd`), record redacted RPC log entries on every call, and make `SandboxFiberAdapter` delegate state load/save to an injected `SandboxStateStore` (backed by Task 4's repository).
- [ ] **Step 4: Run tests & commit**
  Run: `npx vitest run tests/fiber/` — Expected: PASS. Commit `feat(fiber): add Fiber v0.10.1 JSON-RPC client, live adapter, and hybrid sandbox`.

---

### Task 4: Persistence Repository, Session Cookies & Bundled Sample Deliverables

**Files:**
- Create: `scripts/generate-demo-assets.mjs`
- Create: `src/lib/demo/assets/{kora-brand-sheet.png,kora-brand-sheet-preview.webp,moss-hollow-tileset.png,moss-hollow-tileset-preview.webp,ckb-lock-audit.md}`
- Create: `src/lib/demo/seeds.ts`
- Create: `src/lib/store/types.ts`, `src/lib/store/repository.ts`, `src/lib/session.ts`
- Test: `tests/store/repository.test.ts`, `tests/demo/seeds.test.ts`

**Interfaces:**
- Consumes: `sealFile`, `unsealFile`, `computeSha256Hex` from Task 2; `SandboxStateStore` types from Task 3.
- Produces:
  - `DeliveryRepository`: `backend: "upstash" | "filesystem" | "ephemeral-tmp"`, `saveDelivery(record, ciphertext, preview?)`, `getDelivery(id)`, `getCiphertext(id)`, `getPreview(id)`, `appendRpcLog(id, entries)`, `getSandboxSession(sid)`, `saveSandboxSession(sid, state)`, `getGlobalSandboxInvoice(paymentHash)`, `saveGlobalSandboxInvoice(paymentHash, state)`.
  - `session.ts`: `getOrCreateSessionId(request): { sessionId: string; isNew: boolean }`, `attachSessionCookie(response, sessionId)`.
  - `seeds.ts`: `DEMO_SEEDS`, `getSeedDelivery(id)`, `getSeedCiphertext(id)`, `getSeedPreview(id)`, `getSeedRawAsset(slug)`, `getSeedDemoCredentials(id)`.

- [ ] **Step 1: Generate committed authentic sample deliverables & watermarked previews**
  Write `scripts/generate-demo-assets.mjs` using `sharp` to render:
  1. `kora-brand-sheet.png` (1600×1100 crisp Swiss fintech brand identity sheet with logo mark, palette swatches, typography grid, and spec table) + `kora-brand-sheet-preview.webp` (1200px wide diagonally watermarked `LATCH PREVIEW — UNPAID`).
  2. `moss-hollow-tileset.png` (1024×768 crisp 16×16 RPG pixel-art dungeon/forest sprite sheet with clean tile grid & legend) + `moss-hollow-tileset-preview.webp` (diagonally watermarked).
  3. `ckb-lock-audit.md` (realistic ~5 KB CKB lock-script security review with findings, severity table, and Rust patch diff).
  Run `node scripts/generate-demo-assets.mjs` and inspect the generated files.
- [ ] **Step 2: Write failing tests (`tests/store/repository.test.ts`, `tests/demo/seeds.test.ts`)**
  Test cases:
  1. `FileSystemStore` round-trips delivery manifest + raw ciphertext bytes + preview bytes + RPC log append + sandbox session & global invoice state.
  2. Backend selection: returns `"upstash"` when Upstash env vars are set, `"ephemeral-tmp"` when `VERCEL="1"` and Upstash unset (never writes to `.latch-data/` — Review Focus #5), and `"filesystem"` locally.
  3. `seeds.test.ts`: all 3 demo seeds encrypt & decrypt cleanly via `unsealFile()` using their demo preimage, matching their committed `plaintextSha256` byte-for-byte.
- [ ] **Step 3: Run tests to verify failure**
  Run: `npx vitest run tests/store/ tests/demo/` — Expected: FAIL.
- [ ] **Step 4: Implement `types.ts`, `repository.ts`, `session.ts`, `seeds.ts`**
  Implement `UpstashRedisStore` via native `fetch` REST (`SET key value EX ttl`, `GET key`), `FileSystemStore` (configurable root dir `.latch-data/` vs `/tmp/latch-data`), `latch_sid` cookie (`HttpOnly`, `SameSite=Lax`, `Path=/`), and lazy-cached `seeds.ts`.
- [ ] **Step 5: Run tests & commit**
  Run: `npx vitest run tests/store/ tests/demo/` — Expected: PASS. Commit `feat(store): add Upstash/filesystem/tmp repository, session cookies, and demo assets`.

---

### Task 5: Runtime Factory & Complete Next.js API Route Handlers

**Files:**
- Create: `src/lib/runtime.ts`
- Create: `src/app/api/health/route.ts`, `src/app/api/nodes/route.ts`, `src/app/api/nodes/config/route.ts`
- Create: `src/app/api/demo-assets/[slug]/route.ts`
- Create: `src/app/api/deliveries/route.ts`
- Create: `src/app/api/deliveries/[id]/{route.ts,ciphertext/route.ts,preview/route.ts,pay/route.ts,settle/route.ts,cancel/route.ts,reset/route.ts}`
- Test: `tests/api/deliveries-flow.test.ts`

**Interfaces:**
- Consumes: Task 2 (`crypto`), Task 3 (`fiber`), Task 4 (`store`, `session`, `seeds`).
- Produces: All 13 HTTP JSON/binary endpoints matching Spec §6.3 verbatim, plus `getRuntime(override?)` in `src/lib/runtime.ts`.

- [ ] **Step 1: Write failing integration test (`tests/api/deliveries-flow.test.ts`)**
  Invoke the route handler functions directly with `NextRequest` objects:
  1. `POST /api/deliveries` rejects >2.5 MB raw ciphertext with `413` and invalid `paymentHash` with `400` (Review Focus #1).
  2. `GET /api/deliveries` without `?ids=` returns only demo seeds (in sandbox), NEVER leaking created custom `lch_*` deliveries; with `?ids=<id>` returns that custom delivery.
  3. Full custom delivery lifecycle across two distinct sessions (`sid_A` creates, `sid_B` downloads `/ciphertext` + calls `/pay`, `sid_A` calls `/settle` with valid `preimage`, `sid_B` polls `GET /api/deliveries/[id]` and receives `paymentPreimage`, then decrypts ciphertext with `unsealFile`) (Review Focus #3).
  4. `POST /cancel` without valid `creatorCancelToken` returns `403`; with valid token cancels `Received` invoice and returns `InvoiceCancelled`.
  5. `POST /settle` with wrong `paymentPreimage` returns `400` and does NOT settle.
  6. `POST /api/nodes/config` returns `403` when `LATCH_ALLOW_RUNTIME_RPC` is unset.
  7. Creator-Only Live mode (`hasPayerNode: false`): `POST /pay` returns `400` with external-wallet instructions (Review Focus #5).
- [ ] **Step 2: Run test to verify failure**
  Run: `npx vitest run tests/api/deliveries-flow.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement `runtime.ts` and all 13 API route handlers**
  Ensure every handler attaches `latch_sid` cookie when newly minted, never persists `paymentPreimage` on `DeliveryRecord`, enforces `2_621_440` byte raw ciphertext limit, and handles Live-mode `/d/demo-*` cleanly (returns `modeMismatch: true` instead of calling `get_invoice` on nonexistent static hashes).
- [ ] **Step 4: Run tests & commit**
  Run: `npx vitest run tests/api/deliveries-flow.test.ts` — Expected: PASS. Commit `feat(api): add Latch delivery, settlement, cancel, and Fiber node route handlers`.

---

### Task 6: Creator Dispatch Desk (`/`), Dispatch Ledger (`/deliveries`) & Node Console (`/nodes`)

**Files:**
- Create: `src/components/ChannelMeter.tsx`, `src/components/SealDeliveryForm.tsx`, `src/components/SampleDeliveriesBench.tsx`, `src/components/DeliveriesLedgerClient.tsx`, `src/components/NodesConsoleClient.tsx`
- Create: `src/app/page.tsx`, `src/app/deliveries/page.tsx`, `src/app/nodes/page.tsx`

**Interfaces:**
- Consumes: Task 1 tokens/shell, Task 2 (`sealFile`, `createWatermarkedPreview`, `inspectZipEntries`, `saveCreatorKey`, `recordKnownDeliveryId`, `getKnownDeliveryIds`), Task 5 API endpoints.
- Produces: Complete `/`, `/deliveries`, and `/nodes` pages matching Spec §7.5.

- [ ] **Step 1: Build `ChannelMeter.tsx` & `SealDeliveryForm.tsx`**
  - `ChannelMeter`: clean flat horizontal bar (`Client Available`, `HTLC Held`, `Creator Available` in `IBM Plex Mono` `tabular-nums`, CKB + shannons tooltip).
  - `SealDeliveryForm`: drag-and-drop file input (inline validation <= 2.5 MB), deliverable title, client note, CKB amount (with approximate USD reference caption), invoice expiry (`1h`, `6h`, `24h`). Executes client-side WebCrypto sealing with live step labels (`Hashing plaintext` → `Deriving AES-256-GCM key` → `Watermarking preview` → `Issuing Fiber Hold Invoice`), saves keys to `localStorage`, and routes to `/d/[id]?created=1`.
- [ ] **Step 2: Build `SampleDeliveriesBench.tsx` & `/` (`src/app/page.tsx`)**
  - Asymmetric editorial hero (no centered 2-button template, no eyebrows, no hype copy) + live `ChannelMeter` on right.
  - Below: `SealDeliveryForm` alongside / above asymmetric 2+1 `SampleDeliveriesBench` showing real watermarked previews for the 3 samples; in Sandbox mode links directly to `/d/demo-*`; in Live mode provides 1-click **"Seal Sample on Live Fiber"** (fetches `/api/demo-assets/[slug]`, generates fresh random credentials client-side, encrypts, calls `POST /api/deliveries`, navigates to `/d/lch_*`).
- [ ] **Step 3: Build `/deliveries` (`DeliveriesLedgerClient.tsx` + `page.tsx`) & `/nodes` (`NodesConsoleClient.tsx` + `page.tsx`)**
  - `/deliveries`: reads `latch:known-ids`, queries `GET /api/deliveries?ids=...`, renders tabular manifest ledger with status filters (`All`, `Open`, `Received`, `Paid`, `Cancelled`), local key indicator, and links to `/d/[id]`.
  - `/nodes`: live Creator & Client node cards (version, pubkey, peers, channels table, read-only `udt_cfg_infos`), storage backend badge, localhost-only RPC override form (`LATCH_ALLOW_RUNTIME_RPC=true`) or honest read-only explanation on public production, and copyable local dual-node Docker/PowerShell instructions.
- [ ] **Step 4: Verify TypeScript compiles cleanly & commit**
  Run: `npx tsc --noEmit` — Expected: 0 errors. Commit `feat(ui): build Creator Dispatch Desk, Ledger, and Fiber Node Console`.

---

### Task 7: Atomic Delivery Vault (`/d/[id]`) — Preview, Hold Invoice QR, Release Desk, Offline Unlock & Proof Ledger

**Files:**
- Create: `src/components/DeliveryVaultClient.tsx`, `src/components/OfflinePreimagePanel.tsx`, `src/components/RpcTranscript.tsx`
- Create: `src/app/d/[id]/page.tsx`

**Interfaces:**
- Consumes: Task 2 (`unsealFile`, `verifyPreimageMatchesHash`, `loadCreatorKey`, `parseRecoveryKey`, `serializeRecoveryKey`), Task 5 APIs, Task 6 `ChannelMeter`, Task 1 `ProofStamp`.
- Produces: Complete `/d/[id]` hero experience matching Spec §7.5.

- [ ] **Step 1: Build `RpcTranscript.tsx` & `OfflinePreimagePanel.tsx`**
  - `RpcTranscript`: collapsible raw JSON-RPC log showing real method names (`new_invoice`, `send_payment`, `get_invoice`, `settle_invoice`, `cancel_invoice`, `get_payment`), timestamps, latency ms, and copyable payloads.
  - `OfflinePreimagePanel`: accepts any `0x...` 32-byte `payment_preimage` (from an external Fiber wallet) and runs `unsealFile()` completely offline in the browser against `/api/deliveries/[id]/ciphertext` (or a user-selected local `.latch.enc` file!).
- [ ] **Step 2: Build `DeliveryVaultClient.tsx` & `src/app/d/[id]/page.tsx`**
  Implement all 5 states cleanly:
  - **Freshly Created Banner (`?created=1`)**: prompts Creator to copy unlisted Client Link + 1-click **"Download Recovery Key (.latchkey)"**.
  - **Live-Mode Demo Seed Notice**: if `id` starts with `demo-` and server is in `live` mode, render crisp archival notice + 1-click **"Launch Fresh Live Copy"**.
  - **`Open` state**: Watermarked preview / ZIP file-tree / Markdown manifest + BOLT11 `fibt1...` QR code + copyable invoice + **"Download Encrypted File (.latch.enc)"** + primary CTA **"Lock Payment in Fiber HTLC"** (when `hasPayerNode === true`) or external-wallet payment instructions (when `hasPayerNode === false`) + Creator pre-payment **"Cancel Invoice"** (when Creator key present).
  - **`Received` (HTLC Held) state**: Live polling (`2s`), live channel meter showing locked HTLC amount, and Creator Release Deck (auto-unlocked via browser `localStorage` key, `.latchkey` file import, OR explicitly labeled **"Switch to Creator Desk (Demo)"** toggle on Sandbox demo seeds): primary CTA **"Release File & Claim CKB"** (`POST /settle`) + secondary **"Decline & Instant Refund"** (`POST /cancel`).
  - **`Paid` state**: Automatically calls `unsealFile()` in-browser when `paymentPreimage` is returned from `get_payment`, renders 5-step `[ SHA-256 VERIFIED ]` proof checklist, replaces watermarked preview in-place with unwatermarked original (or renders full Markdown / download card), and enables **"Download Original File"**. When `get_payment === null` (Creator-Only / external wallet), prompts buyer directly to paste wallet `payment_preimage` into `OfflinePreimagePanel`.
  - **`Cancelled` / `Expired` state**: Shows decoded `InvoiceCancelled` / `HoldTlcTimeout` refund confirmation + **"Reset Demo Delivery"** (Sandbox seeds only).
- [ ] **Step 3: Type-check, build & commit**
  Run: `npx tsc --noEmit; npm run build` — Expected: PASS with 0 errors. Commit `feat(vault): implement Atomic Delivery Vault with live Hold Invoice settlement and client-side decryption`.

---

### Task 8: Local Dual-Node `fnn v0.10.1` Setup, Human-Written README, Full Test Suite & Visual `unvibe` Audit

**Files:**
- Create: `docker-compose.fiber.yml`, `fiber/creator.yml`, `fiber/client.yml`, `scripts/setup-fiber-nodes.ps1`, `scripts/open-demo-channel.ps1`, `docs/live-fiber-setup.md`, `README.md`

**Interfaces:**
- Produces: Reproducible two-node `nervos/fiber:v0.10.1` CKB Testnet setup + complete verified application ready for Vercel deploy, live video recording, and CKBoost submission.

- [ ] **Step 1: Author `docker-compose.fiber.yml`, `fiber/{creator,client}.yml`, PowerShell helpers & `docs/live-fiber-setup.md`**
  Configure `fiber-creator` (`127.0.0.1:8227`) and `fiber-client` (`127.0.0.1:8229`) on CKB Testnet (`https://testnet.ckbapp.dev/`, `chain: testnet`), plus helper scripts to print Testnet funding addresses, connect peers (`connect_peer`), open channel (`open_channel`), and wait for `ChannelReady`.
- [ ] **Step 2: Author human-written `README.md`**
  Concrete, plain-English technical README: what Latch does, how Fiber Hold Invoices + client-side AES-256-GCM work, honest Live vs. Sandbox table, exact local setup & test commands, what works today vs. v2 roadmap (UDT stablecoin channels, ZK verifiable encryption, milestone chains). Zero AI hype words.
- [ ] **Step 3: Run full automated verification gate**
  Run: `npx vitest run; npx tsc --noEmit; npm run lint; npm run build` — Expected: 100% green, zero errors/warnings.
- [ ] **Step 4: Run live local server + browser end-to-end & `unvibe` audit (`1440px` and `390px`)**
  Verify every flow in a real browser (Create custom delivery → `.latch.enc` download → Lock HTLC → Release & auto-decrypt; Cancel while held → instant refund; Offline preimage paste unlock; `/deliveries`; `/nodes`; `/404`), check zero console/hydration errors, zero horizontal scroll at `390px`, and confirm every `unvibe` finish-checklist item passes.
- [ ] **Step 5: Commit final verified build**
  Commit `docs(fiber): add dual-node fnn v0.10.1 setup, scripts, and tested README`.
