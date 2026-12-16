"use client";

import { RefreshCw, Server, Terminal } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { shannonsToCkb } from "@/lib/fiber/hex";
import type { ChannelSummary, FiberCapabilities, NodeInfoSummary } from "@/lib/fiber/types";
import { ProofStamp } from "./ProofStamp";

interface NodesPayload {
  capabilities: FiberCapabilities;
  storageBackend: string;
  creator: { node: NodeInfoSummary | null; channels: ChannelSummary[] };
  payer: { node: NodeInfoSummary | null; channels: ChannelSummary[] };
}

function NodeCard({
  title,
  node,
  channels,
  emptyPayerNote,
}: {
  title: string;
  node: NodeInfoSummary | null;
  channels: ChannelSummary[];
  emptyPayerNote?: string;
}) {
  return (
    <section className="rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Server className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
          <h2 className="font-serif text-[22px] font-medium leading-[1.2]">{title}</h2>
        </div>
        {node ? (
          <ProofStamp
            label={node.reachable ? `v${node.version}` : "UNREACHABLE"}
            tone={node.reachable ? "settled" : "danger"}
          />
        ) : (
          <ProofStamp label="EXTERNAL WALLET" tone="neutral" />
        )}
      </div>

      {!node ? (
        <p className="text-[15px] text-[var(--text-muted)]">
          {emptyPayerNote || "Not configured."}
        </p>
      ) : (
        <>
          {node.error && (
            <div className="rounded-[var(--radius-control)] border border-[var(--danger)] p-3 font-mono text-xs text-[var(--danger)]">
              {node.error}
            </div>
          )}

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 border-t border-[var(--line)] pt-3 text-[14px]">
            <div>
              <dt className="text-[var(--text-muted)]">Endpoint</dt>
              <dd className="font-mono text-xs text-[var(--text)] break-all">{node.rpcUrlLabel}</dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Node name</dt>
              <dd className="font-mono text-xs text-[var(--text)]">{node.nodeName}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-[var(--text-muted)]">Identity pubkey</dt>
              <dd className="font-mono text-xs text-[var(--text)] break-all">
                {node.pubkey || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">Channels / Peers</dt>
              <dd className="font-mono text-xs tabular-nums text-[var(--text)]">
                {node.channelCount} open ({node.pendingChannelCount} pending), {node.peersCount} peers
              </dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">UDT whitelist (read-only)</dt>
              <dd className="font-mono text-xs text-[var(--text)]">
                {node.udtConfigs.length > 0
                  ? node.udtConfigs.map((u) => u.name).join(", ")
                  : "CKB only"}
              </dd>
            </div>
          </dl>

          <div className="border-t border-[var(--line)] pt-3">
            <h3 className="text-[14px] font-medium text-[var(--text)]">Active Channels</h3>
            {channels.length === 0 ? (
              <p className="mt-1.5 text-[14px] text-[var(--text-muted)]">
                No open channels reported by <code className="font-mono text-xs">list_channels</code> yet.
              </p>
            ) : (
              <div className="mt-2 overflow-x-auto">
                <table className="w-full border-collapse text-left font-mono text-xs">
                  <thead>
                    <tr className="border-b border-[var(--line)] text-[var(--text-muted)]">
                      <th className="py-2 pr-3">State</th>
                      <th className="py-2 pr-3 text-right">Local</th>
                      <th className="py-2 pr-3 text-right">HTLC Held</th>
                      <th className="py-2 text-right">Remote</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)] tabular-nums">
                    {channels.map((ch) => (
                      <tr key={ch.channelId}>
                        <td className="py-2 pr-3 text-[var(--text)]">{ch.stateName}</td>
                        <td className="py-2 pr-3 text-right text-[var(--text)]">
                          {shannonsToCkb(ch.localBalanceShannons)} CKB
                        </td>
                        <td className="py-2 pr-3 text-right text-[var(--held)]">
                          {shannonsToCkb(
                            BigInt(ch.offeredTlcBalanceShannons) +
                              BigInt(ch.receivedTlcBalanceShannons),
                          )}{" "}
                          CKB
                        </td>
                        <td className="py-2 text-right text-[var(--text-muted)]">
                          {shannonsToCkb(ch.remoteBalanceShannons)} CKB
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}

export function NodesConsoleClient() {
  const [data, setData] = useState<NodesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [creatorUrl, setCreatorUrl] = useState("http://127.0.0.1:8227");
  const [payerUrl, setPayerUrl] = useState("http://127.0.0.1:8229");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/nodes", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as NodesPayload;
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function applyRpcConfig(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/nodes/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          creatorRpcUrl: creatorUrl.trim() || null,
          payerRpcUrl: payerUrl.trim() || null,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Could not update RPC endpoints");
      setStatusMsg("Connected runtime Fiber RPC endpoints.");
      await load();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to save endpoints");
    } finally {
      setSaving(false);
    }
  }

  async function switchToSandbox() {
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/nodes/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resetToSandbox: true }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Could not switch mode");
      setStatusMsg("Switched back to Fiber Testnet Sandbox mode.");
      await load();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to switch mode");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-[34px] font-medium leading-[1.1] tracking-[-0.02em]">
            Fiber Network Nodes & Channels
          </h1>
          <p className="mt-1.5 text-[16px] text-[var(--text-muted)] max-w-[64ch]">
            Inspect live <code className="font-mono text-sm text-[var(--text)]">fnn v0.10.1</code> node telemetry, active channel liquidity, and storage status.
          </p>
        </div>

        <button
          type="button"
          onClick={() => load()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface)] px-4 py-2 text-[14px] font-medium text-[var(--text)] hover:bg-[var(--surface-subtle)]"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>Refresh telemetry</span>
        </button>
      </div>

      {data?.storageBackend === "ephemeral-tmp" && (
        <div className="rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface-subtle)] px-4 py-3 text-[14px] text-[var(--text)]">
          Ephemeral demo storage (<code className="font-mono text-xs">/tmp</code>) is active on this serverless deployment. Configure <code className="font-mono text-xs">UPSTASH_REDIS_REST_URL</code> for multi-instance custom delivery persistence; the 3 bundled sample vaults always work deterministically.
        </div>
      )}

      {loading && !data ? (
        <div className="rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] p-8 text-[var(--text-muted)]">
          Querying Fiber nodes…
        </div>
      ) : data ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <NodeCard
            title="Creator Fiber Node"
            node={data.creator.node}
            channels={data.creator.channels}
          />
          <NodeCard
            title="Client / Payer Fiber Node"
            node={data.payer.node}
            channels={data.payer.channels}
            emptyPayerNote="Creator-Only Live mode is active. Buyers pay the BOLT11 Hold Invoice from their own external Fiber wallet and paste the revealed payment_preimage into Latch's Offline Unlock panel."
          />
        </div>
      ) : null}

      {/* Localhost-only runtime RPC config */}
      <section className="rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-[22px] font-medium leading-[1.2]">
            Local Fiber v0.10.1 Connection
          </h2>
          <ProofStamp
            label={data?.capabilities.allowRuntimeRpc ? "LOCALHOST OVERRIDE ENABLED" : "ENV LOCKED"}
            tone={data?.capabilities.allowRuntimeRpc ? "accent" : "neutral"}
          />
        </div>

        {data?.capabilities.allowRuntimeRpc ? (
          <form onSubmit={applyRpcConfig} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="creator-rpc" className="block text-[14px] font-medium">
                  Creator fnn JSON-RPC URL
                </label>
                <input
                  id="creator-rpc"
                  type="url"
                  value={creatorUrl}
                  onChange={(e) => setCreatorUrl(e.target.value)}
                  placeholder="http://127.0.0.1:8227"
                  className="mt-1.5 block min-h-[44px] w-full rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label htmlFor="payer-rpc" className="block text-[14px] font-medium">
                  Client / Payer fnn JSON-RPC URL (optional)
                </label>
                <input
                  id="payer-rpc"
                  type="url"
                  value={payerUrl}
                  onChange={(e) => setPayerUrl(e.target.value)}
                  placeholder="http://127.0.0.1:8229"
                  className="mt-1.5 block min-h-[44px] w-full rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 font-mono text-sm"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[44px] items-center rounded-[var(--radius-control)] bg-[var(--accent)] px-5 py-2 text-[15px] font-medium text-[var(--surface)] hover:bg-[var(--accent-hover)] disabled:opacity-60"
              >
                {saving ? "Connecting…" : "Connect Live Fiber Nodes"}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={switchToSandbox}
                className="inline-flex min-h-[44px] items-center rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface)] px-4 py-2 text-[15px] font-medium text-[var(--text)] hover:bg-[var(--surface-subtle)]"
              >
                Switch to Sandbox Mode
              </button>
            </div>
            {statusMsg && (
              <p className="font-mono text-xs text-[var(--text)]">{statusMsg}</p>
            )}
          </form>
        ) : (
          <p className="text-[15px] text-[var(--text-muted)] max-w-[66ch]">
            Runtime RPC URL overrides are locked on public deployments to prevent SSRF. To connect your own live <code className="font-mono text-xs text-[var(--text)]">fnn v0.10.1</code> nodes, clone the repo and set <code className="font-mono text-xs text-[var(--text)]">FIBER_CREATOR_RPC_URL</code> and <code className="font-mono text-xs text-[var(--text)]">FIBER_PAYER_RPC_URL</code> in <code className="font-mono text-xs text-[var(--text)]">.env.local</code>.
          </p>
        )}

        <div className="rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface-subtle)] p-4">
          <div className="flex items-center gap-2 text-[14px] font-medium text-[var(--text)]">
            <Terminal className="h-4 w-4" aria-hidden="true" />
            <span>Run two live Fiber v0.10.1 Testnet nodes locally (no L1 sync)</span>
          </div>
          <pre className="mt-2 overflow-x-auto font-mono text-xs leading-relaxed text-[var(--text)]">
{`# Option 1 — Native Windows PowerShell helper (downloads official fnn v0.10.1)
.\\scripts\\setup-fiber-nodes.ps1
.\\scripts\\open-demo-channel.ps1

# Option 2 — Docker Compose (macOS / Linux / Windows with Docker)
docker compose -f docker-compose.fiber.yml up -d

# Then start Latch against your live local nodes:
FIBER_CREATOR_RPC_URL=http://127.0.0.1:8227
FIBER_PAYER_RPC_URL=http://127.0.0.1:8229
LATCH_ALLOW_RUNTIME_RPC=true`}
          </pre>
        </div>
      </section>
    </div>
  );
}
