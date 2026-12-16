import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const outDir = path.resolve(process.cwd(), "src/lib/demo/assets");
mkdirSync(outDir, { recursive: true });

function buildWatermarkSvg(width, height, tag) {
  const lines = [];
  for (let y = -height; y <= height * 2; y += 110) {
    for (let x = -width; x <= width * 2; x += 430) {
      lines.push(
        `<text x="${x}" y="${y}" font-family="monospace" font-size="20" font-weight="700" fill="#0D1520" fill-opacity="0.34" transform="rotate(-28 ${width / 2} ${height / 2})">LATCH PREVIEW — UNPAID — ${tag}</text>`,
      );
      lines.push(
        `<text x="${x - 1}" y="${y - 1}" font-family="monospace" font-size="20" font-weight="700" fill="#FFFFFF" fill-opacity="0.72" transform="rotate(-28 ${width / 2} ${height / 2})">LATCH PREVIEW — UNPAID — ${tag}</text>`,
      );
    }
  }
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <rect width="100%" height="100%" fill="#0D1520" fill-opacity="0.16"/>
      ${lines.join("\n")}
    </svg>`,
  );
}

// 1. Kora Fintech Brand Identity Sheet (1600x1100 editorial graphic)
const koraBrandSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1100" viewBox="0 0 1600 1100">
  <rect width="1600" height="1100" fill="#F6F8FB"/>
  <rect x="48" y="48" width="1504" height="1004" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2"/>
  <line x1="48" y1="156" x2="1552" y2="156" stroke="#CBD5E1" stroke-width="2"/>
  <text x="96" y="114" font-family="Georgia, serif" font-size="38" font-weight="600" fill="#0D1520">Kora Treasury — Visual Identity Specification v2.4</text>
  <text x="1220" y="112" font-family="monospace" font-size="18" fill="#475569">DELIVERABLE SHEET 01 / FINAL</text>

  <!-- Primary Logomark Panel -->
  <rect x="96" y="204" width="660" height="390" fill="#0D1520"/>
  <g transform="translate(178, 304)">
    <rect x="0" y="0" width="150" height="150" rx="8" fill="none" stroke="#F6F8FB" stroke-width="10"/>
    <path d="M44 36 L44 114 M44 75 L96 36 M66 64 L106 114" stroke="#38BDF8" stroke-width="12" stroke-linecap="square" fill="none"/>
    <text x="188" y="88" font-family="Georgia, serif" font-size="78" font-weight="500" fill="#FFFFFF" letter-spacing="-2">Kora</text>
    <text x="192" y="132" font-family="monospace" font-size="19" fill="#94A3B8">CROSS-BORDER SETTLEMENT</text>
  </g>
  <text x="120" y="564" font-family="monospace" font-size="16" fill="#94A3B8">CLEARSPACE: 2x STROKE (24PX MIN)   LOCKUP: PRIMARY HORIZONTAL</text>

  <!-- Monochrome & Grid Panel -->
  <rect x="796" y="204" width="708" height="390" fill="#EBF0F6" stroke="#CBD5E1" stroke-width="1.5"/>
  <g stroke="#CBD5E1" stroke-width="1">
    <line x1="876" y1="204" x2="876" y2="594"/>
    <line x1="956" y1="204" x2="956" y2="594"/>
    <line x1="1036" y1="204" x2="1036" y2="594"/>
    <line x1="1116" y1="204" x2="1116" y2="594"/>
    <line x1="1196" y1="204" x2="1196" y2="594"/>
    <line x1="1276" y1="204" x2="1276" y2="594"/>
    <line x1="1356" y1="204" x2="1356" y2="594"/>
    <line x1="796" y1="284" x2="1504" y2="284"/>
    <line x1="796" y1="364" x2="1504" y2="364"/>
    <line x1="796" y1="444" x2="1504" y2="444"/>
    <line x1="796" y1="524" x2="1504" y2="524"/>
  </g>
  <rect x="876" y="284" width="240" height="240" fill="none" stroke="#0D1520" stroke-width="6"/>
  <path d="M944 336 L944 472 M944 404 L1038 336 M982 384 L1052 472" stroke="#0E5A8A" stroke-width="16" stroke-linecap="square" fill="none"/>
  <text x="1156" y="344" font-family="Georgia, serif" font-size="28" fill="#0D1520">Geometric Construction</text>
  <text x="1156" y="388" font-family="monospace" font-size="16" fill="#475569">GRID MODULE: 80px</text>
  <text x="1156" y="420" font-family="monospace" font-size="16" fill="#475569">ANGLE: 36 DEG DIAGONAL</text>
  <text x="1156" y="452" font-family="monospace" font-size="16" fill="#475569">OPTICAL WEIGHT: 16u</text>
  <text x="1156" y="484" font-family="monospace" font-size="16" fill="#475569">EXPORT: SVG + PNG @3X</text>

  <!-- Palette Specification Row -->
  <text x="96" y="656" font-family="Georgia, serif" font-size="26" fill="#0D1520">Production Colour Tokens (WCAG 2.2 AA Verified)</text>
  <g transform="translate(96, 682)">
    <rect x="0" y="0" width="260" height="148" fill="#0D1520"/>
    <text x="18" y="106" font-family="monospace" font-size="18" fill="#FFFFFF">Archival Ink</text>
    <text x="18" y="132" font-family="monospace" font-size="15" fill="#94A3B8">#0D1520  18.2:1</text>

    <rect x="284" y="0" width="260" height="148" fill="#0E5A8A"/>
    <text x="302" y="106" font-family="monospace" font-size="18" fill="#FFFFFF">Maritime Cobalt</text>
    <text x="302" y="132" font-family="monospace" font-size="15" fill="#E0F2FE">#0E5A8A   7.2:1</text>

    <rect x="568" y="0" width="260" height="148" fill="#0F6B50"/>
    <text x="586" y="106" font-family="monospace" font-size="18" fill="#FFFFFF">Settlement Green</text>
    <text x="586" y="132" font-family="monospace" font-size="15" fill="#D1FAE5">#0F6B50   6.3:1</text>

    <rect x="852" y="0" width="260" height="148" fill="#475569"/>
    <text x="870" y="106" font-family="monospace" font-size="18" fill="#FFFFFF">Slate Secondary</text>
    <text x="870" y="132" font-family="monospace" font-size="15" fill="#E2E8F0">#475569   7.6:1</text>

    <rect x="1136" y="0" width="272" height="148" fill="#F4F6F9" stroke="#CBD5E1" stroke-width="2"/>
    <text x="1154" y="106" font-family="monospace" font-size="18" fill="#0D1520">Porcelain Ground</text>
    <text x="1154" y="132" font-family="monospace" font-size="15" fill="#475569">#F4F6F9   BASE</text>
  </g>

  <!-- Typography Specimen Footer -->
  <line x1="96" y1="874" x2="1504" y2="874" stroke="#CBD5E1" stroke-width="1.5"/>
  <text x="96" y="928" font-family="Georgia, serif" font-size="34" fill="#0D1520">Aa Bb Cc  —  Newsreader Display 48/52  |  Source Sans 3 Body 17/25</text>
  <text x="96" y="972" font-family="monospace" font-size="18" fill="#475569">IBM Plex Mono Tabular Numerals:  0123456789   CKB 120.00000000   SHA-256 VERIFIED</text>
  <text x="96" y="1014" font-family="monospace" font-size="15" fill="#475569">COMMERCIAL LICENSE TRANSFERS UPON ATOMIC FIBER NETWORK HOLD INVOICE SETTLEMENT</text>
</svg>`);

// 2. Moss Hollow 16x16 Pixel-Art RPG Tileset Atlas (1024x768)
function makeTilePixels(x0, y0, size, grid, palette) {
  const rects = [];
  const cell = size / 8;
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const ch = grid[r][c];
      const fill = palette[ch];
      if (fill) {
        rects.push(`<rect x="${x0 + c * cell}" y="${y0 + r * cell}" width="${cell}" height="${cell}" fill="${fill}"/>`);
      }
    }
  }
  return rects.join("");
}

const tilePalette = {
  G: "#2E6F40", g: "#48955A", l: "#72BC7A", d: "#1D4A2B",
  S: "#64748B", s: "#94A3B8", k: "#334155", h: "#CBD5E1",
  W: "#1D4ED8", w: "#3B82F6", c: "#93C5FD",
  B: "#78350F", b: "#B45309", y: "#F59E0B", o: "#FDE68A",
  R: "#991B1B", r: "#EF4444", p: "#FCA5A5",
  K: "#0F172A", F: "#F8FAFC",
};

const tiles = [
  {
    name: "MOSS_GRASS",
    grid: [
      "GGgGGgGG",
      "GgGlGGGg",
      "GGGgGGlG",
      "dGGGGGgG",
      "GGlGGdGG",
      "GGGgGGGG",
      "GgGGGlGg",
      "GGdGGGGd",
    ],
  },
  {
    name: "STONE_PATH",
    grid: [
      "kSSSkSSk",
      "ShsSShsS",
      "SSSkSSSk",
      "kkkkkkkk",
      "SkSSSkSS",
      "sShsSShs",
      "SkSSSkSS",
      "kkkkkkkk",
    ],
  },
  {
    name: "DUNGEON_WALL",
    grid: [
      "khhhkhhh",
      "kSSSkSSS",
      "kkkkkkkk",
      "SSkhhhkS",
      "SSkSSSkS",
      "kkkkkkkk",
      "khhhkhhh",
      "kSSSkSSS",
    ],
  },
  {
    name: "DEEP_WATER",
    grid: [
      "WWWWWWWW",
      "WwwWWWWW",
      "WWcwwWWW",
      "WWWWWWWW",
      "WWWWwwWW",
      "WWWWWcwW",
      "WwwWWWWW",
      "WWWWWWWW",
    ],
  },
  {
    name: "PINE_TREE",
    grid: [
      "   dd   ",
      "  dGGd  ",
      " dGglGd ",
      "  dGGd  ",
      " dGglGd ",
      "dGGglGGd",
      "   BB   ",
      "   BB   ",
    ],
  },
  {
    name: "OAK_CHEST",
    grid: [
      "        ",
      " KKKKKK ",
      " KbbbbK ",
      " KbyybK ",
      " KKKKKK ",
      " KbBybK ",
      " KBBBBK ",
      " KKKKKK ",
    ],
  },
  {
    name: "LANTERN",
    grid: [
      "   KK   ",
      "  KssK  ",
      "  KooK  ",
      "  KyyK  ",
      "  KooK  ",
      "  KssK  ",
      "   KK   ",
      "  KKKK  ",
    ],
  },
  {
    name: "ELIXIR",
    grid: [
      "   KK   ",
      "   bb   ",
      "  KFFK  ",
      " KprrRK ",
      " KrrrRK ",
      " KrrRRK ",
      "  KKKK  ",
      "        ",
    ],
  },
  {
    name: "HERO_IDLE",
    grid: [
      "  KKKK  ",
      " KssssK ",
      " KFFFFK ",
      " KWKWWK ",
      " KWWWWK ",
      " KBBBBK ",
      "  K  K  ",
      "  K  K  ",
    ],
  },
  {
    name: "KEY_RELIC",
    grid: [
      "  KKKK  ",
      " KyyyyK ",
      " KyKKyK ",
      " KyyyyK ",
      "   yy   ",
      "   yyy  ",
      "   yy   ",
      "   yyy  ",
    ],
  },
  {
    name: "IRON_GATE",
    grid: [
      "KKKKKKKK",
      "KsKsKsKs",
      "KsKsKsKs",
      "KKKKKKKK",
      "KsKsKsKs",
      "KsKsKsKs",
      "KsKsKsKs",
      "KKKKKKKK",
    ],
  },
  {
    name: "BRIDGE",
    grid: [
      "KKKKKKKK",
      "BbBbBbBb",
      "BbBbBbBb",
      "bBbBbBbB",
      "BbBbBbBb",
      "BbBbBbBb",
      "bBbBbBbB",
      "KKKKKKKK",
    ],
  },
];

const tileSvgs = tiles
  .map((tile, idx) => {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const x = 80 + col * 224;
    const y = 148 + row * 190;
    return `
      <rect x="${x - 8}" y="${y - 8}" width="144" height="144" fill="#1E293B" stroke="#334155" stroke-width="2"/>
      ${makeTilePixels(x, y, 128, tile.grid, tilePalette)}
      <text x="${x}" y="${y + 160}" font-family="monospace" font-size="14" fill="#94A3B8">${tile.name}</text>
    `;
  })
  .join("\n");

const tilesetSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="768" viewBox="0 0 1024 768">
  <rect width="1024" height="768" fill="#0F172A"/>
  <rect x="24" y="24" width="976" height="720" fill="#0F172A" stroke="#334155" stroke-width="2"/>
  <text x="64" y="80" font-family="Georgia, serif" font-size="34" fill="#F8FAFC">Moss Hollow — 16×16 RPG Tileset Atlas (12 Sprites)</text>
  <text x="64" y="112" font-family="monospace" font-size="15" fill="#94A3B8">PIXEL-PERFECT NEAREST-NEIGHBOR MASTER PNG  |  GODOT / UNITY / PHASER READY  |  CC0 COMMERCIAL RIGHTS</text>
  ${tileSvgs}
</svg>`);

// 3. CKB Lock Script Security Review (Markdown deliverable)
const auditMarkdown = `# CKB Lock Script Security Review — Multi-Party Vault v0.4

**Client:** Nile Labs Engineering  
**Auditor:** Independent CKB Script Reviewer  
**Target:** \`contracts/vault-lock/src/entry.rs\` (commit \`94c1f0a\`)  
**Scope:** Witness validation, sighash coverage, cell-capacity conservation, and HTLC timelock boundary checks.

---

## Executive Summary

The audited lock script enforces two unlock paths: a cooperative 2-of-2 signature path and a hash-and-time-locked refund path. Overall cell layout and \`ckb_std\` syscall usage are clean, but **one High-severity issue** and **two Medium-severity issues** must be patched before mainnet deployment.

| ID | Severity | Component | Summary | Status |
|---|---|---|---|---|
| F-01 | High | \`verify_refund_path\` | Relative since flag not checked against epoch/timestamp mode mask | Patch included |
| F-02 | Medium | \`load_witness_args\` | Missing zero-fill on witness output type before blake2b sighash | Patch included |
| F-03 | Low | \`check_change_capacity\` | Unchecked subtraction risks panic on malformed fee-draining tx | Patch included |

---

## Finding F-01 (High): Missing \`since\` Metric-Flag Enforcement

In \`verify_refund_path\`, the script compares \`input_since & 0x00ff_ffff_ffff_ffff\` directly against \`args.refund_delay_seconds\` without confirming that the upper 8 bits specify **relative timestamp mode** (\`0xC0\`). A malicious counterparty can supply a block-number relative \`since\` (\`0x80\`) with a numerically equivalent value to satisfy the comparison early (or stall settlement).

### Recommended Patch (\`contracts/vault-lock/src/entry.rs\`)

\`\`\`diff
- const RELATIVE_FLAG: u64 = 1 << 63;
+ const RELATIVE_TIMESTAMP_MASK: u64 = 0xE000_0000_0000_0000;
+ const RELATIVE_TIMESTAMP_FLAG: u64 = 0xC000_0000_0000_0000;
+ const VALUE_MASK: u64 = 0x00FF_FFFF_FFFF_FFFF;

  fn verify_refund_since(input_since: u64, min_delay_secs: u64) -> Result<(), Error> {
-     if input_since & RELATIVE_FLAG == 0 {
-         return Err(Error::InvalidSince);
-     }
-     let value = input_since & 0x00ff_ffff_ffff_ffff;
+     if (input_since & RELATIVE_TIMESTAMP_MASK) != RELATIVE_TIMESTAMP_FLAG {
+         return Err(Error::InvalidSinceMode);
+     }
+     let value = input_since & VALUE_MASK;
      if value < min_delay_secs {
          return Err(Error::TimelockNotElapsed);
      }
      Ok(())
  }
\`\`\`

---

## Finding F-02 (Medium): Sighash Witness Binding

Ensure all trailing witnesses beyond \`inputs.len()\` are hashed into the blake2b transcript (matching \`secp256k1_blake160_sighash_all\`) so an attacker cannot append malleable metadata to change the transaction witness hash without invalidating signatures.

---

## Verification Checklist
- [x] Re-ran \`ckb-testtool\` unit tests across cooperative, refund, and malformed-since cases.
- [x] Verified cycle consumption remains under \`1.9M\` cycles on CKB Meepo VM v2.
- [x] Confirmed SHA-256 commitment matches Latch atomic delivery manifest.
`;

async function main() {
  const koraPngPath = path.join(outDir, "kora-brand-sheet.png");
  const koraPrevPath = path.join(outDir, "kora-brand-sheet-preview.webp");
  await sharp(koraBrandSvg).png({ compressionLevel: 9 }).toFile(koraPngPath);
  const koraResized = await sharp(koraPngPath).resize({ width: 1200 }).toBuffer({ resolveWithObject: true });
  await sharp(koraResized.data)
    .composite([{ input: buildWatermarkSvg(koraResized.info.width, koraResized.info.height, "KORA BRAND") }])
    .webp({ quality: 80 })
    .toFile(koraPrevPath);

  const tilesPngPath = path.join(outDir, "moss-hollow-tileset.png");
  const tilesPrevPath = path.join(outDir, "moss-hollow-tileset-preview.webp");
  await sharp(tilesetSvg).png({ compressionLevel: 9 }).toFile(tilesPngPath);
  const tilesResized = await sharp(tilesPngPath).resize({ width: 1024 }).toBuffer({ resolveWithObject: true });
  await sharp(tilesResized.data)
    .composite([{ input: buildWatermarkSvg(tilesResized.info.width, tilesResized.info.height, "MOSS HOLLOW") }])
    .webp({ quality: 80 })
    .toFile(tilesPrevPath);

  writeFileSync(path.join(outDir, "ckb-lock-audit.md"), auditMarkdown, "utf8");
  console.log("Generated demo assets in", outDir);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
