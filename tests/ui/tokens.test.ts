import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../..");

describe("Latch airy editorial tokens and unvibe guards", () => {
  it("defines airy gallery tokens, uses @layer base, avoids gradients, and honors prefers-reduced-motion", () => {
    const css = readFileSync(path.join(root, "src/app/globals.css"), "utf8");

    const requiredTokens = [
      "--bg: #F8F9FB",
      "--surface: #FFFFFF",
      "--surface-subtle: #F1F3F6",
      "--text: #111317",
      "--text-muted: #434A56",
      "--line: #E3E7EE",
      "--accent: #111317",
      "--settled: #059669",
      "--held: #2563EB",
      "--danger: #DC2626",
    ];

    for (const token of requiredTokens) {
      expect(css.toLowerCase()).toContain(token.toLowerCase());
    }

    expect(css).toContain("@layer base");
    expect(css).toContain('html[data-theme="dark"]');
    expect(css).toContain("scroll-behavior: smooth");
    expect(css).toContain("prefers-reduced-motion: reduce");
    expect(css).not.toMatch(/linear-gradient|radial-gradient|background-clip:\s*text/i);
  });

  it("loads Newsreader (with italic), Source_Sans_3, and IBM_Plex_Mono without banned fonts", () => {
    const layout = readFileSync(path.join(root, "src/app/layout.tsx"), "utf8");

    expect(layout).toContain("Newsreader");
    expect(layout).toContain("Source_Sans_3");
    expect(layout).toContain("IBM_Plex_Mono");
    expect(layout).not.toMatch(
      /\b(Inter|Poppins|Montserrat|Space_Grotesk|Geist|Playfair_Display|Fraunces)\b/,
    );
  });
});
