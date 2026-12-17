"use client";

import { CheckCircle2, RefreshCw, Server, Terminal } from "lucide-react";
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

function MiniChannelMatrix({ channels }: { channels: ChannelSummary[] }) {
  const local = channels.reduce((acc, ch) => acc + BigInt(ch.localBalanceShannons || "0"), 0n);
  const held = channels.reduce(
    (acc, ch) =>
      acc + BigInt(ch.offeredTlcBalanceShannons || "0") + BigInt(ch.receivedTlcBalanceShannons || "0"),
    0n,
  );
  const remote = channels.reduce((acc, ch) => acc + BigInt(ch.remoteBalanceShannons || "0"), 0n);
  const total = local + held + remote;
  const cells = 24;

  let localCells = total > 0n ? Number((local * BigInt(cells)) / total) : 0;
  let heldCells = total > 0n ? Number((held * BigInt(cells)) / total) : 0;
  if (local > 0n && localCells === 0) localCells = 1;
  if (held > 0n && heldCells === 0) heldCells = 1;
  const remoteCells = Math.max(0, cells - localCells - heldCells);

  const items: Array<"local" | "held" | "remote" | "empty"> = [];
  if (total <= 0n) {
    for (let i = 0; i < cells; i++) items.push("empty");
  } else {
    for (let i = 0; i < localCells; i++) items.push("local");
    for (let i = 0; i < heldCells; i++) items.push("held");
    for (let i = 0; i < remoteCells; i++) items.push("remote");
  }

  return (
    <div
      role="img"
      aria-label={`Local ${shannonsToCkb(local)} CKB, Held ${shannonsToCkb(held)} CKB, Peer ${shannonsToCkb(remote)} CKB`}
      className="grid gap-[3px] rounded-[10px] border border-[var(--line)] bg-[var(--bg)] p-1.5"
      style={{ gridTemplateColumns: `repeat(${cells}, minmax(0, 1fr))` }}
    >
      {items.map((kind, i) => (
        <span
          key={i}
          aria-hidden="true"
          className={`h-3.5 rounded-[3px] ${
            kind === "local"
              ? "bg-[var(--text)]"
              : kind === "held"
                ? "bg-[var(--held)]"
                : kind === "remote"
                  ? "bg-[var(--settled)]"
                  : "bg-[var(--line)]"
          }`}
        />
      ))}
    </div>
  );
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
    <section className="airy-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--bg)]/50 px-6 py-4">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--text)]">
            <Server className="h-4 w-4" aria-hidden="true" />
          </span>
          <h2 className="font-serif text-[23px] font-normal leading-[1.2]">{title}</h2>
        </div>
        {node ? (
          <ProofStamp
            label={node.reachable ? `Online v${node.version}` : "Offline"}
            tone={node.reachable ? "settled" : "danger"}
          />
        ) : (
          <ProofStamp label="External Wallet" tone="neutral" />
        )}
      </div>

      <div className="p-6 space-y-4">
        {!node ? (
          <p className="text-[15px] text-[var(--text-muted)]">
            {emptyPayerNote || "Not connected."}
          </p>
        ) : (
          <>
            {node.error && (
              <div className="rounded-[12px] border border-[var(--danger)]/40 bg-[var(--danger-surface)] p-3 font-mono text-xs text-[var(--danger)]">
                {node.error}
              </div>
            )}

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 text-[14px]">
              <div>
                <dt className="text-[var(--text-muted)]">Address</dt>
                <dd className="font-mono text-xs text-[var(--text)] break-all">{node.rpcUrlLabel}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Node name</dt>
                <dd className="font-mono text-xs text-[var(--text)]">{node.nodeName}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[var(--text-muted)]">Node ID (pubkey)</dt>
                <dd className="font-mono text-xs text-[var(--text)] break-all">
                  {node.pubkey || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Payment channels / peers</dt>
                <dd className="font-mono text-xs tabular-nums text-[var(--text)]">
                  {node.channelCount} open ({node.pendingChannelCount} pending), {node.peersCount} peers
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Supported assets</dt>
                <dd className="font-mono text-xs text-[var(--text)]">
                  {node.udtConfigs.length > 0
                    ? node.udtConfigs.map((u) => u.name).join(", ")
                    : "CKB"}
                </dd>
              </div>
            </dl>

            <div className="border-t border-[var(--line)] pt-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[14px] font-medium text-[var(--text)]">Payment Channels</h3>
                {channels.length > 0 && (
                  <span className="font-mono text-[12px] text-[var(--text-muted)]">
                    Local / Held / Peer
                  </span>
                )}
              </div>

              {channels.length === 0 ? (
                <p className="text-[14px] text-[var(--text-muted)]">
                  No open payment channels found on this node yet.
                </p>
              ) : (
                <>
                  <MiniChannelMatrix channels={channels} />
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left font-mono text-xs">
                      <thead>
                        <tr className="border-b border-[var(--line)] text-[var(--text-muted)]">
                          <th className="py-2 pr-3">Status</th>
                          <th className="py-2 pr-3 text-right">Local</th>
                          <th className="py-2 pr-3 text-right">Held</th>
                          <th className="py-2 text-right">Peer</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--line)] tabular-nums">
                        {channels.map((ch) => (
                          <tr key={ch.channelId}>
                            <td className="py-2 pr-3 font-medium text-[var(--text)]">
                              {ch.stateName}
                            </td>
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
                            <td className="py-2 text-right text-[var(--settled)]">
                              {shannonsToCkb(ch.remoteBalanceShannons)} CKB
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

export function NodesConsoleClient() {
  const [data, setData] = useState<NodesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [creatorUrl, setCreatorUrl] = useState("http://127.0.0.1:8227");
  const [payerUrl, setPayerUrl] = useState("http://127.0.0.1:8229");
  const [statusMsg, setStatusMsg] = useState<{ text: string; tone: "ok" | "error"; id: number } | null>(null);
  const [pendingAction, setPendingAction] = useState<"live" | "sandbox" | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) {
      setRefreshing(true);
    }
    try {
      const res = await fetch("/api/nodes", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as NodesPayload;
        setData(json);
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("latch:mode-changed", {
              detail: {
                mode: json.capabilities.mode,
                hasPayerNode: json.capabilities.hasPayerNode,
                currency: json.capabilities.currency,
                storageBackend: json.storageBackend,
              },
            }),
          );
        }
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load({ silent: true });
  }, [load]);

  async function applyRpcConfig(event: FormEvent) {
    event.preventDefault();
    if (pendingAction !== null) return;
    setPendingAction("live");
    try {
      const res = await fetch("/api/nodes/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          creatorRpcUrl: creatorUrl.trim() || null,
          payerRpcUrl: payerUrl.trim() || null,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        creatorNode?: NodeInfoSummary | null;
        payerNode?: NodeInfoSummary | null;
      };
      if (!res.ok) throw new Error(json.error || "Could not connect to Fiber nodes");
      await load({ silent: true });
      if (json.creatorNode && !json.creatorNode.reachable) {
        setStatusMsg({
          text: `Saved URL, but Creator node is unreachable at ${creatorUrl.trim()}. Check that fnn is running.`,
          tone: "error",
          id: Date.now(),
        });
      } else if (json.payerNode && !json.payerNode.reachable) {
        setStatusMsg({
          text: `Creator node connected, but Buyer node is unreachable at ${payerUrl.trim()}.`,
          tone: "error",
          id: Date.now(),
        });
      } else {
        setStatusMsg({ text: "Connected to your local Fiber nodes.", tone: "ok", id: Date.now() });
      }
    } catch (err) {
      setStatusMsg({
        text: err instanceof Error ? err.message : "Could not save node URLs",
        tone: "error",
        id: Date.now(),
      });
    } finally {
      setPendingAction(null);
    }
  }

  async function switchToSandbox() {
    if (pendingAction !== null) return;
    setPendingAction("sandbox");
    try {
      const res = await fetch("/api/nodes/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resetToSandbox: true }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Could not switch mode");
      await load({ silent: true });
      setStatusMsg({ text: "Switched to Demo Sandbox mode.", tone: "ok", id: Date.now() });
    } catch (err) {
      setStatusMsg({
        text: err instanceof Error ? err.message : "Could not switch mode",
        tone: "error",
        id: Date.now(),
      });
    } finally {
      setPendingAction(null);
    }
  }

  const isLiveMode = data?.capabilities.mode === "live";

  const openChannelsTotal =
    (data?.creator.channels.length ?? 0) + (data?.payer.channels.length ?? 0);

  return (
    <div className="bg-[var(--bg)] text-[var(--text)] pb-14">
      {/* BAND 1: AIRY GALLERY HEADER + TELEMETRY SUMMARY */}
      <section className="border-b border-[var(--line)] bg-[var(--surface)]/75">
        <div className="mx-auto max-w-[1220px] px-4 sm:px-8 py-9 sm:py-11 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div className="space-y-1.5">
              <h1 className="font-serif text-[36px] sm:text-[46px] font-normal leading-[1.06] tracking-[-0.025em] text-[var(--text)]">
                Fiber Nodes &amp; <span className="italic">payment channels.</span>
              </h1>
              <p className="text-[16px] text-[var(--text-muted)] max-w-[62ch]">
                See whether Latch is running on live Nervos Fiber{" "}
                <code className="font-mono text-sm text-[var(--text)]">v0.10.1</code> Testnet
                nodes or Demo Sandbox mode, and inspect channel balances.
              </p>
            </div>

            <button
              type="button"
              onClick={() => load()}
              disabled={refreshing}
              className="airy-pill-secondary inline-flex min-h-[44px] items-center gap-2 px-4 py-2 text-[14px] font-medium"
            >
              <RefreshCw
                className={`h-4 w-4 transition-transform duration-300 ${refreshing ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>Refresh status</span>
            </button>
          </div>

          {data && (
            <div className="airy-card grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--line)] font-mono text-xs overflow-hidden">
              <div className="px-5 py-4">
                <div className="text-[var(--text-muted)]">Mode</div>
                <div className="mt-1 flex items-center gap-2 font-medium text-[var(--text)]">
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full ${
                      data.capabilities.mode === "live"
                        ? "bg-[var(--settled)]"
                        : "bg-[var(--held)]"
                    }`}
                  />
                  <span>
                    {data.capabilities.mode === "live"
                      ? data.capabilities.hasPayerNode
                        ? "Live (2 Nodes)"
                        : "Live (Creator Node)"
                      : "Demo Sandbox"}
                  </span>
                </div>
              </div>
              <div className="px-5 py-4">
                <div className="text-[var(--text-muted)]">Creator Node</div>
                <div className="mt-1 font-medium text-[var(--text)]">
                  {data.creator.node?.reachable ? `Online (v${data.creator.node.version})` : "Offline"}
                </div>
              </div>
              <div className="px-5 py-4">
                <div className="text-[var(--text-muted)]">Open Channels</div>
                <div className="mt-1 font-medium tabular-nums text-[var(--text)]">
                  {openChannelsTotal} active ({data.capabilities.currency})
                </div>
              </div>
              <div className="px-5 py-4">
                <div className="text-[var(--text-muted)]">Storage</div>
                <div className="mt-1 font-medium uppercase text-[var(--text)]">
                  {data.storageBackend}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* BAND 2: NODES & LOCAL SETUP */}
      <div className="mx-auto max-w-[1220px] px-4 sm:px-8 pt-8 space-y-8">
        {data?.storageBackend === "ephemeral-tmp" && (
          <div className="rounded-[14px] border border-[var(--line)] bg-[var(--surface)] px-5 py-3.5 text-[14px] text-[var(--text-muted)]">
            Temporary demo storage is active on this hosted preview. The 3 built-in sample
            deliveries always work smoothly; add{" "}
            <code className="font-mono text-xs text-[var(--text)]">UPSTASH_REDIS_REST_URL</code>{" "}
            for permanent custom uploads.
          </div>
        )}

        {loading && !data ? (
          <div className="airy-card p-8 font-mono text-sm text-[var(--text-muted)]">
            Checking Nervos Fiber nodes…
          </div>
        ) : data ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <NodeCard
              title="Creator Node"
              node={data.creator.node}
              channels={data.creator.channels}
            />
            <NodeCard
              title="Buyer / Payer Node"
              node={data.payer.node}
              channels={data.payer.channels}
              emptyPayerNote="Creator-Only Live mode is active. Buyers pay using their own external Fiber wallet and paste the unlock key from their wallet to decrypt the file."
            />
          </div>
        ) : null}

        {/* Local Fiber Connection */}
        <section className="airy-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--bg)]/50 px-6 py-4">
            <h2 className="font-serif text-[24px] font-normal leading-[1.2]">
              Connect your own <span className="italic">local Fiber nodes</span>
            </h2>
            <ProofStamp
              label={data?.capabilities.allowRuntimeRpc ? "Localhost Ready" : "Public Preview"}
              tone={data?.capabilities.allowRuntimeRpc ? "accent" : "neutral"}
            />
          </div>

          <div className="p-6 space-y-5">
            {data?.capabilities.allowRuntimeRpc ? (
              <form onSubmit={applyRpcConfig} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="creator-rpc" className="block text-[14px] font-medium">
                      Creator node RPC URL
                    </label>
                    <input
                      id="creator-rpc"
                      type="url"
                      value={creatorUrl}
                      onChange={(e) => setCreatorUrl(e.target.value)}
                      placeholder="http://127.0.0.1:8227"
                      className="mt-1.5 block h-[44px] w-full rounded-[12px] border border-[var(--line-strong)] bg-[var(--surface)] px-3.5 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="payer-rpc" className="block text-[14px] font-medium">
                      Buyer node RPC URL (optional)
                    </label>
                    <input
                      id="payer-rpc"
                      type="url"
                      value={payerUrl}
                      onChange={(e) => setPayerUrl(e.target.value)}
                      placeholder="http://127.0.0.1:8229"
                      className="mt-1.5 block h-[44px] w-full rounded-[12px] border border-[var(--line-strong)] bg-[var(--surface)] px-3.5 font-mono text-sm"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={pendingAction !== null}
                    aria-pressed={isLiveMode}
                    className={`inline-flex min-h-[44px] min-w-[210px] items-center justify-center gap-2 px-5 py-2 text-[14px] font-medium transition-colors duration-200 ${
                      isLiveMode ? "airy-pill-primary" : "airy-pill-secondary"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 rounded-full transition-colors duration-200 ${
                        isLiveMode ? "bg-[var(--settled-bright)]" : "bg-[var(--line-strong)]"
                      }`}
                    />
                    <span>
                      {pendingAction === "live"
                        ? "Connecting…"
                        : isLiveMode
                          ? "Live Nodes Connected"
                          : "Connect Live Nodes"}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={pendingAction !== null}
                    aria-pressed={!isLiveMode && Boolean(data)}
                    onClick={switchToSandbox}
                    className={`inline-flex min-h-[44px] min-w-[210px] items-center justify-center gap-2 px-5 py-2 text-[14px] font-medium transition-colors duration-200 ${
                      !isLiveMode && data ? "airy-pill-primary" : "airy-pill-secondary"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 rounded-full transition-colors duration-200 ${
                        !isLiveMode && data ? "bg-[var(--held-bright)]" : "bg-[var(--line-strong)]"
                      }`}
                    />
                    <span>
                      {pendingAction === "sandbox"
                        ? "Switching…"
                        : !isLiveMode && data
                          ? "Demo Sandbox Active"
                          : "Use Demo Sandbox"}
                    </span>
                  </button>
                </div>

                {/* Reserved height prevents any layout jump below when status updates */}
                <div aria-live="polite" className="min-h-[24px] flex items-center">
                  {statusMsg ? (
                    <p
                      key={statusMsg.id}
                      className={`latch-fade-swap inline-flex items-center gap-1.5 font-mono text-xs ${
                        statusMsg.tone === "error"
                          ? "text-[var(--danger)]"
                          : "text-[var(--settled)]"
                      }`}
                    >
                      {statusMsg.tone === "ok" && (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>{statusMsg.text}</span>
                    </p>
                  ) : (
                    <p className="font-mono text-xs text-[var(--text-muted)]">
                      Switch instantly between your live local Fiber nodes and Demo Sandbox mode.
                    </p>
                  )}
                </div>
              </form>
            ) : (
              <p className="text-[15px] text-[var(--text-muted)] max-w-[66ch]">
                For security on public deployments, custom node URLs can only be changed when
                running Latch on your own computer. Clone the repository and set{" "}
                <code className="font-mono text-xs text-[var(--text)]">FIBER_CREATOR_RPC_URL</code>{" "}
                and{" "}
                <code className="font-mono text-xs text-[var(--text)]">FIBER_PAYER_RPC_URL</code>{" "}
                in <code className="font-mono text-xs text-[var(--text)]">.env.local</code>.
              </p>
            )}

            <div className="w-full overflow-hidden rounded-[14px] bg-[var(--obsidian)] text-[var(--obsidian-text)]">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--obsidian-line)] bg-[var(--obsidian-surface)] px-4 py-2.5 font-mono text-xs">
                <span className="flex items-center gap-2 font-medium text-[var(--obsidian-text)]">
                  <Terminal className="h-3.5 w-3.5 text-[var(--settled-bright)]" aria-hidden="true" />
                  <span>LOCAL_FIBER_SETUP.SH</span>
                </span>
                <span className="text-[var(--obsidian-muted)]">quick local developer setup</span>
              </div>
              <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-[var(--obsidian-text)]">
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
          </div>
        </section>
      </div>
    </div>
  );
}
