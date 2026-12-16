import type { RecoveryKeyFile } from "./vault";

const KEY_PREFIX = "latch:keys:";
const KNOWN_IDS_KEY = "latch:known-ids";

export function saveCreatorKey(cred: RecoveryKeyFile): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${KEY_PREFIX}${cred.deliveryId}`, JSON.stringify(cred));
    recordKnownDeliveryId(cred.deliveryId);
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function loadCreatorKey(deliveryId: string): RecoveryKeyFile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`${KEY_PREFIX}${deliveryId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RecoveryKeyFile;
    if (parsed?.version !== 1 || parsed?.deliveryId !== deliveryId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function recordKnownDeliveryId(deliveryId: string): void {
  if (typeof window === "undefined") return;
  try {
    const existing = getKnownDeliveryIds();
    const next = [deliveryId, ...existing.filter((id) => id !== deliveryId)].slice(0, 60);
    window.localStorage.setItem(KNOWN_IDS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

export function getKnownDeliveryIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KNOWN_IDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string" && item.startsWith("lch_"));
  } catch {
    return [];
  }
}
