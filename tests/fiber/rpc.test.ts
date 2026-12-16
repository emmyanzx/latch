import { describe, expect, it, vi } from "vitest";
import { LiveFnnAdapter, PayerNodeUnavailableError } from "@/lib/fiber/live-adapter";
import { FiberRpcClient, FiberRpcError, sanitizeRpcUrlForDisplay } from "@/lib/fiber/rpc";

describe("Fiber v0.10.1 JSON-RPC wire format and LiveFnnAdapter", () => {
  it("sends exact v0.10.1 Hold Invoice payload (omitting payment_preimage, setting hash_algorithm sha256)", async () => {
    const captured: Array<{ url: string; body: Record<string, unknown> }> = [];
    const mockFetch = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      captured.push({ url: String(url), body });
      return new Response(
        JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: {
            invoice_address: "fibt120000000001mockholdinvoice",
            invoice: {
              currency: "Fibt",
              amount: "0x2cb417800",
              data: {
                payment_hash: `0x${"11".repeat(32)}`,
                timestamp: "0x1a27f2a62b0",
                attrs: [{ hash_algorithm: "sha256" }],
              },
            },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const adapter = new LiveFnnAdapter({
      creatorRpcUrl: "http://127.0.0.1:8227",
      payerRpcUrl: "http://127.0.0.1:8229",
      currency: "Fibt",
      allowRuntimeRpc: true,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const res = await adapter.createHoldInvoice(
      {
        amountShannons: 12_000_000_000n,
        description: "Kora brand sheet",
        paymentHash: `0x${"11".repeat(32)}`,
        expirySeconds: 3600,
      },
      "sid_test",
    );

    expect(res.invoiceAddress).toBe("fibt120000000001mockholdinvoice");
    expect(captured).toHaveLength(1);
    const req = captured[0].body;
    expect(req.jsonrpc).toBe("2.0");
    expect(req.method).toBe("new_invoice");
    const params = req.params as Array<Record<string, unknown>>;
    expect(Array.isArray(params)).toBe(true);
    expect(params[0]).toMatchObject({
      amount: "0x2cb417800",
      currency: "Fibt",
      description: "Kora brand sheet",
      payment_hash: `0x${"11".repeat(32)}`,
      hash_algorithm: "sha256",
      expiry: "0xe10",
      final_expiry_delta: "0x5265c00",
    });
    expect("payment_preimage" in params[0]).toBe(false);
    expect(res.rpcLog[0].method).toBe("new_invoice");
  });

  it("uses empty params array [] for node_info and object array [{}] for list_channels", async () => {
    const bodies: Array<Record<string, unknown>> = [];
    const mockFetch = vi.fn(async (_url: string | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      bodies.push(body);
      const result =
        body.method === "node_info"
          ? {
              version: "0.10.1",
              pubkey: "03aabb",
              node_name: "creator",
              channel_count: "0x1",
              pending_channel_count: "0x0",
              peers_count: "0x1",
              udt_cfg_infos: [{ name: "RUSD" }],
            }
          : { channels: [] };
      return new Response(JSON.stringify({ jsonrpc: "2.0", id: body.id, result }), { status: 200 });
    });

    const rpc = new FiberRpcClient("http://127.0.0.1:8227", "creator", mockFetch as unknown as typeof fetch);
    await rpc.nodeInfo();
    await rpc.listChannels();

    expect(bodies[0].params).toEqual([]);
    expect(bodies[1].params).toEqual([{}]);
  });

  it("supports Creator-Only Live mode when payerRpcUrl is null", async () => {
    const mockFetch = vi.fn(async () => new Response("{}", { status: 200 }));
    const adapter = new LiveFnnAdapter({
      creatorRpcUrl: "http://127.0.0.1:8227",
      payerRpcUrl: null,
      currency: "Fibt",
      allowRuntimeRpc: false,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(adapter.capabilities.mode).toBe("live");
    expect(adapter.capabilities.hasPayerNode).toBe(false);
    expect(await adapter.getNodeInfo("payer", "sid_test")).toBeNull();
    expect(await adapter.listChannels("payer", "sid_test")).toEqual([]);
    expect(await adapter.getPayment(`0x${"22".repeat(32)}`, "sid_test")).toBeNull();
    await expect(
      adapter.sendPayment("fibt1test", `0x${"22".repeat(32)}`, 100_000_000n, "sid_test"),
    ).rejects.toBeInstanceOf(PayerNodeUnavailableError);
  });

  it("strips userinfo credentials from rpcUrlLabel and passes an abort timeout signal to fetch", async () => {
    expect(sanitizeRpcUrlForDisplay("https://alice:supersecret@rpc.example.com:8227/path?token=1")).toBe(
      "https://rpc.example.com:8227/path",
    );
    expect(sanitizeRpcUrlForDisplay("http://127.0.0.1:8227")).toBe("http://127.0.0.1:8227");

    let capturedSignal: AbortSignal | undefined | null;
    const hangingFetch = vi.fn(async (_url: string | URL, init?: RequestInit) => {
      capturedSignal = init?.signal;
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("The operation was aborted due to timeout", "TimeoutError"));
        });
      });
    });

    const rpc = new FiberRpcClient(
      "https://user:pass@127.0.0.1:8227",
      "creator",
      hangingFetch as unknown as typeof fetch,
      50,
    );

    await expect(rpc.nodeInfo()).rejects.toBeInstanceOf(FiberRpcError);
    expect(capturedSignal).toBeDefined();
    expect(capturedSignal?.aborted).toBe(true);

    // Also verify nodeInfo() strips credentials from returned rpcUrlLabel
    const okFetch = vi.fn(async (_url: string | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { id: string };
      return new Response(
        JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: { version: "0.10.1", pubkey: "03aa", node_name: "creator" },
        }),
        { status: 200 },
      );
    });
    const okRpc = new FiberRpcClient(
      "https://user:secretpass@127.0.0.1:8227",
      "creator",
      okFetch as unknown as typeof fetch,
    );
    const { summary } = await okRpc.nodeInfo();
    expect(summary.rpcUrlLabel).toBe("https://127.0.0.1:8227");
    expect(summary.rpcUrlLabel).not.toContain("secretpass");
  });
});
