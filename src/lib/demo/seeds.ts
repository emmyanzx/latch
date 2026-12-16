import { readFileSync } from "node:fs";
import path from "node:path";
import {
  computeSha256Hex,
  type Hex32,
  hexToBytes,
  type RecoveryKeyFile,
  sealFile,
} from "@/lib/crypto/vault";
import { ckbToShannons } from "@/lib/fiber/hex";
import type { DeliveryRecord } from "@/lib/store/types";

export const DEMO_SEED_IDS = [
  "demo-brand-kit",
  "demo-pixel-tileset",
  "demo-security-audit",
] as const;

export type DemoSeedId = (typeof DEMO_SEED_IDS)[number];

interface SeedDefinition {
  id: DemoSeedId;
  slug: string;
  title: string;
  description: string;
  creatorName: string;
  filename: string;
  mimeType: string;
  previewFilename?: string;
  previewMimeType?: string;
  amountCkb: string;
  demoPreimage: Hex32;
  demoCancelToken: Hex32;
  deterministicIvHex: string;
}

const SEED_DEFINITIONS: Record<DemoSeedId, SeedDefinition> = {
  "demo-brand-kit": {
    id: "demo-brand-kit",
    slug: "brand-kit",
    title: "Kora Fintech Brand Identity Sheet",
    description:
      "Production visual identity sheet with geometric logomark construction, WCAG AA colour tokens, and typography grid for Kora Treasury.",
    creatorName: "Tunde Adebayo — Identity Studio",
    filename: "kora-brand-sheet.png",
    mimeType: "image/png",
    previewFilename: "kora-brand-sheet-preview.webp",
    previewMimeType: "image/webp",
    amountCkb: "120",
    demoPreimage: "0x4a7f2c91b8e04d35c61a9e2b7d40f813e5a90c21d4f6b8a1c3e50792b4d6f812",
    demoCancelToken: "0x11223344556677889900aabbccddeeff11223344556677889900aabbccddeeff",
    deterministicIvHex: "0102030405060708090a0b0c",
  },
  "demo-pixel-tileset": {
    id: "demo-pixel-tileset",
    slug: "pixel-tileset",
    title: "Moss Hollow 16×16 RPG Tileset Atlas",
    description:
      "12 nearest-neighbor pixel-art environment & prop sprites (moss grass, stone paths, dungeon walls, chest, lantern, hero, relic key) ready for Godot or Phaser.",
    creatorName: "Sari Kusuma — Pixel Atelier",
    filename: "moss-hollow-tileset.png",
    mimeType: "image/png",
    previewFilename: "moss-hollow-tileset-preview.webp",
    previewMimeType: "image/webp",
    amountCkb: "65",
    demoPreimage: "0x8b3e19d4a2c7f065e18b4a9c3d7e2051f6a8c4b2d9e03175a6c8b4e2f019375a",
    demoCancelToken: "0x22334455667788990011bbccddeeff0022334455667788990011bbccddeeff00",
    deterministicIvHex: "1112131415161718191a1b1c",
  },
  "demo-security-audit": {
    id: "demo-security-audit",
    slug: "security-audit",
    title: "CKB Multi-Party Lock Script Security Review",
    description:
      "Full Markdown audit report covering relative timestamp since-flag validation, blake2b sighash witness binding, and exact Rust patch diff for Nile Labs.",
    creatorName: "Chidi Okafor — Script Audit",
    filename: "ckb-lock-audit.md",
    mimeType: "text/markdown",
    amountCkb: "250",
    demoPreimage: "0xc9d204e8b7a135f60c4e8a2b6d9f1357a8c0e246b8d0f214a6c8e0b2d4f6082a",
    demoCancelToken: "0x33445566778899001122ccddeeff001133445566778899001122ccddeeff0011",
    deterministicIvHex: "2122232425262728292a2b2c",
  },
};

interface CachedSeedBundle {
  delivery: DeliveryRecord;
  ciphertext: Uint8Array;
  preview: Uint8Array | null;
  rawBytes: Uint8Array;
  credentials: RecoveryKeyFile;
}

const assetsDir = path.resolve(process.cwd(), "src/lib/demo/assets");
const seedCache = new Map<DemoSeedId, CachedSeedBundle>();

export function isDemoSeedId(id: string): id is DemoSeedId {
  return (DEMO_SEED_IDS as readonly string[]).includes(id);
}

async function buildSeedBundle(id: DemoSeedId): Promise<CachedSeedBundle> {
  const existing = seedCache.get(id);
  if (existing) return existing;

  const def = SEED_DEFINITIONS[id];
  const rawBytes = new Uint8Array(readFileSync(path.join(assetsDir, def.filename)));
  const preview = def.previewFilename
    ? new Uint8Array(readFileSync(path.join(assetsDir, def.previewFilename)))
    : null;

  const [paymentHash, cancelTokenHash] = await Promise.all([
    computeSha256Hex(hexToBytes(def.demoPreimage)),
    computeSha256Hex(hexToBytes(def.demoCancelToken)),
  ]);

  const sealed = await sealFile({
    deliveryId: def.id,
    preimage: def.demoPreimage,
    paymentHash,
    plaintext: rawBytes,
    deterministicIv: hexToBytes(def.deterministicIvHex),
  });

  const amountShannons = ckbToShannons(def.amountCkb);
  const invoiceAddress = `fibt1${amountShannons.toString()}1p${paymentHash.slice(2)}${amountShannons.toString(16).padStart(16, "0").slice(0, 8)}sandbox`;

  const delivery: DeliveryRecord = {
    id: def.id,
    isDemoSeed: true,
    title: def.title,
    description: def.description,
    creatorName: def.creatorName,
    filename: def.filename,
    mimeType: def.mimeType,
    fileSizeBytes: rawBytes.byteLength,
    amountCkb: def.amountCkb,
    amountShannons: amountShannons.toString(),
    currency: "Fibt",
    assetSymbol: "CKB",
    paymentHash,
    cancelTokenHash,
    plaintextSha256: sealed.plaintextSha256,
    ivBase64: sealed.ivBase64,
    invoiceAddress,
    expirySeconds: 3600,
    finalExpiryDeltaMs: 86_400_000,
    createdAtIso: "2026-12-16T09:00:00.000Z",
    fiberMode: "sandbox",
    hasPreviewImage: Boolean(preview),
    previewMimeType: def.previewMimeType,
    rpcLog: [
      {
        timestamp: "2026-12-16T09:00:00.000Z",
        role: "creator",
        method: "new_invoice",
        mode: "sandbox",
        durationMs: 2,
        requestPreview: JSON.stringify([
          {
            amount: `0x${amountShannons.toString(16)}`,
            currency: "Fibt",
            description: def.title,
            payment_hash: paymentHash,
            hash_algorithm: "sha256",
            expiry: "0xe10",
            final_expiry_delta: "0x5265c00",
          },
        ]),
        responsePreview: JSON.stringify({ invoice_address: invoiceAddress, status: "Open" }),
      },
    ],
  };

  const bundle: CachedSeedBundle = {
    delivery,
    ciphertext: sealed.ciphertext,
    preview,
    rawBytes,
    credentials: {
      version: 1,
      deliveryId: def.id,
      paymentHash,
      preimage: def.demoPreimage,
      creatorCancelToken: def.demoCancelToken,
    },
  };

  seedCache.set(id, bundle);
  return bundle;
}

export async function getAllSeedDeliveries(): Promise<DeliveryRecord[]> {
  return Promise.all(DEMO_SEED_IDS.map(async (id) => structuredClone((await buildSeedBundle(id)).delivery)));
}

export async function getSeedDelivery(id: string): Promise<DeliveryRecord | null> {
  if (!isDemoSeedId(id)) return null;
  return structuredClone((await buildSeedBundle(id)).delivery);
}

export async function getSeedCiphertext(id: string): Promise<Uint8Array | null> {
  if (!isDemoSeedId(id)) return null;
  return new Uint8Array((await buildSeedBundle(id)).ciphertext);
}

export async function getSeedPreview(id: string): Promise<Uint8Array | null> {
  if (!isDemoSeedId(id)) return null;
  const preview = (await buildSeedBundle(id)).preview;
  return preview ? new Uint8Array(preview) : null;
}

export async function getSeedDemoCredentials(id: string): Promise<RecoveryKeyFile | null> {
  if (!isDemoSeedId(id)) return null;
  return structuredClone((await buildSeedBundle(id)).credentials);
}

export async function getSeedRawAsset(slug: string): Promise<{
  id: DemoSeedId;
  title: string;
  description: string;
  creatorName: string;
  filename: string;
  mimeType: string;
  amountCkb: string;
  bytes: Uint8Array;
} | null> {
  const match = Object.values(SEED_DEFINITIONS).find((d) => d.slug === slug);
  if (!match) return null;
  const bundle = await buildSeedBundle(match.id);
  return {
    id: match.id,
    title: match.title,
    description: match.description,
    creatorName: match.creatorName,
    filename: match.filename,
    mimeType: match.mimeType,
    amountCkb: match.amountCkb,
    bytes: new Uint8Array(bundle.rawBytes),
  };
}
