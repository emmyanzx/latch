import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../..");

describe("Latch archival visual tokens and unvibe guards", () => {
  it("defines all 11 semantic color tokens and honors prefers-reduced-motion", () => {
    const css = readFileSync(path.join(root, "src/app/globals.css"), "utf8");

    const requiredTokens = [
      "--bg: #F4F6F9",
      "--surface: #FFFFFF",
      "--surface-subtle: #EBF0F6",
      "--text: #0D1520",
      "--text-muted: #475569",
      "--line: #CBD5E1",
      "--accent: #0E5A8A",
      "--accent-hover: #0A466D",
      "--settled: #0F6B50",
      "--held: #1E40AF",
      "--danger: #B91C1C",
    ];

    for (const token of requiredTokens) {
      expect(css.toLowerCase()).toContain(token.toLowerCase());
    }

    expect(css).toContain("prefers-reduced-motion: reduce");
    expect(css).not.toMatch(/linear-gradient|radial-gradient|background-clip:\s*text/i);
  });

  it("loads Newsreader, Source_Sans_3, and IBM_Plex_Mono in root layout without banned fonts", () => {
    const layout = readFileSync(path.join(root, "src/app/layout.tsx"), "utf8");

    expect(layout).toContain("Newsreader");
    expect(layout).toContain("Source_Sans_3");
    expect(layout).toContain("IBM_Plex_Mono");
    expect(layout).not.toMatch(/\b(Inter|Poppins|Montserrat|Space_Grotesk|Geist|Playfair_Display|Fraunces)\b/);
  });
});
