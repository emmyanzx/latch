import { describe, expect, it } from "vitest";
import {
  bigintToHex,
  ckbToShannons,
  formatFiberErrorMessage,
  hexToBigint,
  isHex32,
  shannonsToCkb,
} from "@/lib/fiber/hex";

describe("Fiber CKB shannon BigInt and hex helpers", () => {
  it("converts positive decimal CKB strings cleanly to shannons BigInt and 0x hex", () => {
    expect(ckbToShannons("120")).toBe(12_000_000_000n);
    expect(bigintToHex(12_000_000_000n)).toBe("0x2cb417800");
    expect(ckbToShannons("0.25")).toBe(25_000_000n);
    expect(ckbToShannons("1.00000001")).toBe(100_000_001n);
    expect(shannonsToCkb(12_000_000_000n)).toBe("120");
    expect(shannonsToCkb(25_000_000n)).toBe("0.25");
    expect(shannonsToCkb(100_000_001n)).toBe("1.00000001");
    expect(hexToBigint("0x2cb417800")).toBe(12_000_000_000n);
  });

  it("rejects zero, negative, non-numeric, >8-decimal, and u128-overflow CKB strings", () => {
    expect(() => ckbToShannons("0")).toThrow();
    expect(() => ckbToShannons("-5")).toThrow();
    expect(() => ckbToShannons("abc")).toThrow();
    expect(() => ckbToShannons("0.000000001")).toThrow();
    expect(() => ckbToShannons("")).toThrow();
    expect(() => ckbToShannons("99999999999999999999999999999999")).toThrow();
  });

  it("validates 32-byte 0x-prefixed Hex32 strings", () => {
    expect(isHex32(`0x${"ab".repeat(32)}`)).toBe(true);
    expect(isHex32(`0x${"AB".repeat(32)}`)).toBe(true);
    expect(isHex32(`${"ab".repeat(32)}`)).toBe(false);
    expect(isHex32(`0x${"ab".repeat(31)}`)).toBe(false);
    expect(isHex32(`0x${"zz".repeat(32)}`)).toBe(false);
  });

  it("translates raw Fiber RPC insufficient-liquidity shannon errors into plain CKB copy", () => {
    const raw =
      "Fiber RPC send_payment failed (-32000): Send payment error: Failed to build route, Insufficient balance: max outbound liquidity 1000000000 is insufficient, required amount: 12000000000";
    const friendly = formatFiberErrorMessage(raw);
    expect(friendly).toContain("10 CKB available");
    expect(friendly).toContain("120 CKB is required");
    expect(friendly).not.toContain("12000000000");
    expect(formatFiberErrorMessage("Fiber RPC get_invoice failed (-32000): invoice not found")).toContain(
      "different mode",
    );
    expect(formatFiberErrorMessage("fetch failed (ECONNREFUSED)")).toContain("Network page");
  });
});
