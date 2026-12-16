# Running Latch Against Two Live Fiber v0.10.1 Testnet Nodes

Latch runs cleanly in two modes:

1. **Hosted Fiber Testnet Sandbox** (zero setup — real browser `AES-256-GCM` & `SHA-256` crypto over simulated channels).
2. **Live `fnn v0.10.1` Mode** — connects directly to real Nervos Fiber Network nodes on CKB Testnet (`https://testnet.ckbapp.dev/`, zero L1 node sync required).

---

## Option A: Native Windows Quickstart (No Docker Needed)

1. Boot both local `fnn v0.10.1` Testnet nodes:
   ```powershell
   .\scripts\setup-fiber-nodes.ps1
   ```
   This downloads `fnn_v0.10.1-x86_64-windows.tar.gz`, generates fresh local keys under `.fiber-local/`, and starts:
   - `latch-creator` at `http://127.0.0.1:8227` (P2P port `8228`)
   - `latch-client` at `http://127.0.0.1:8229` (P2P port `8230`)

2. Claim free Testnet CKB from [https://faucet.nervos.org/](https://faucet.nervos.org/) for your client node's funding address (at least 600 CKB recommended).

3. Open a direct CKB Testnet channel from `latch-client` to `latch-creator`:
   ```powershell
   .\scripts\open-demo-channel.ps1 -FundingCkb 500
   ```
   Wait ~20–40 seconds for CKB Testnet confirmation until `ChannelReady` prints.

4. Point Latch at both live nodes in `.env.local`:
   ```env
   FIBER_CREATOR_RPC_URL=http://127.0.0.1:8227
   FIBER_PAYER_RPC_URL=http://127.0.0.1:8229
   FIBER_CURRENCY=Fibt
   LATCH_ALLOW_RUNTIME_RPC=true
   ```
   Start Latch (`npm run dev`), visit `http://localhost:3000/nodes` to verify both live nodes and your `ChannelReady` balance, then upload any file or click **Seal Sample on Live Fiber**!

---

## Option B: Docker Compose (macOS / Linux / Windows Docker)

```bash
docker compose -f docker-compose.fiber.yml up -d
```

Then set `FIBER_CREATOR_RPC_URL=http://127.0.0.1:8227` and `FIBER_PAYER_RPC_URL=http://127.0.0.1:8229` in `.env.local`.

---

## Option C: Creator-Only Live Mode (External Fiber Wallet)

Set **only** `FIBER_CREATOR_RPC_URL=http://127.0.0.1:8227` and omit `FIBER_PAYER_RPC_URL`.
- Latch creates real Hold Invoices on your Creator node (`new_invoice` with `hash_algorithm: "sha256"`).
- Clients scan or copy the `fibt1...` Hold Invoice and pay from `fnn-cli` or any Fiber wallet.
- Once settled, clients paste the `payment_preimage` learned by their wallet (`get_payment`) into Latch's **Offline Preimage Unlock** panel to decrypt `.latch.enc` locally in their browser.
