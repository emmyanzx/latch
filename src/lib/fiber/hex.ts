import type { Hex32 } from "@/lib/crypto/vault";
import type { FiberCurrency } from "./types";

export const SHANNONS_PER_CKB = 100_000_000n;
const MAX_U128 = (1n << 128n) - 1n;
const DECIMAL_CKB_REGEX = /^\d+(\.\d{1,8})?$/;
const HEX32_REGEX = /^0x[0-9a-fA-F]{64}$/;

export function isHex32(value: string): value is Hex32 {
  return HEX32_REGEX.test(value);
}

export function ckbToShannons(decimalCkb: string): bigint {
  const trimmed = decimalCkb.trim();
  if (!DECIMAL_CKB_REGEX.test(trimmed)) {
    throw new Error("CKB amount must be a positive number with at most 8 decimal places");
  }
  const [wholePart, fracPart = ""] = trimmed.split(".");
  const whole = BigInt(wholePart);
  const paddedFrac = fracPart.padEnd(8, "0");
  const frac = BigInt(paddedFrac);
  const total = whole * SHANNONS_PER_CKB + frac;
  if (total <= 0n) {
    throw new Error("CKB amount must be greater than zero");
  }
  if (total > MAX_U128) {
    throw new Error("CKB amount exceeds Fiber u128 shannon limit");
  }
  return total;
}

export function shannonsToCkb(shannons: bigint | string): string {
  const val = typeof shannons === "string" ? BigInt(shannons) : shannons;
  const negative = val < 0n;
  const abs = negative ? -val : val;
  const whole = abs / SHANNONS_PER_CKB;
  const frac = abs % SHANNONS_PER_CKB;
  if (frac === 0n) {
    return `${negative ? "-" : ""}${whole.toString()}`;
  }
  const fracStr = frac.toString().padStart(8, "0").replace(/0+$/, "");
  return `${negative ? "-" : ""}${whole.toString()}.${fracStr}`;
}

export function bigintToHex(value: bigint | number): `0x${string}` {
  const big = typeof value === "number" ? BigInt(Math.trunc(value)) : value;
  if (big < 0n) {
    throw new Error("Hex quantity cannot be negative");
  }
  return `0x${big.toString(16)}`;
}

export function hexToBigint(hex: string | undefined | null): bigint {
  if (!hex) return 0n;
  const trimmed = hex.trim();
  if (!/^0x[0-9a-fA-F]+$/.test(trimmed)) {
    return 0n;
  }
  return BigInt(trimmed);
}

export function defaultFinalExpiryDeltaMs(currency: FiberCurrency): number {
  // fnn v0.10.1 Testnet/Mainnet requires 16h..14d; Devnet accepts shorter delta
  return currency === "Fibd" ? 917_408 : 86_400_000; // 0xDFFA0 vs 0x5265c00 (24h)
}

export function formatCkbApproxUsd(amountCkb: string, usdPerCkb = 0.0045): string {
  const numeric = Number.parseFloat(amountCkb);
  if (!Number.isFinite(numeric) || numeric <= 0) return "$0.00";
  const usd = numeric * usdPerCkb;
  if (usd < 0.01) return "<$0.01";
  return `$${usd.toFixed(2)}`;
}
