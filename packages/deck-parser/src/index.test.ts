import { describe, expect, it } from "vitest";
import { normalizeCardName, parseDecklist } from "./index";

describe("decklist parser", () => {
  it("supports common plain text, sideboard prefix, foil, printing and quantity forms", () => {
    const parsed = parseDecklist(
      [
        "Commander",
        "1 Sol Ring (C21) 263 *F*",
        "Deck",
        "3x Plague Myr",
        "99 Island",
        "SB: 2 Negate",
        "# a note",
        "// another comment",
      ].join("\n"),
    );
    expect(parsed.diagnostics).toEqual([]);
    expect(parsed.entries).toEqual([
      expect.objectContaining({
        name: "Sol Ring",
        qty: 1,
        setCode: "C21",
        collectorNumber: "263",
        foil: true,
        board: "commander",
      }),
      expect.objectContaining({ name: "Plague Myr", qty: 3, board: "main" }),
      expect.objectContaining({ name: "Island", qty: 99, board: "main" }),
      expect.objectContaining({ name: "Negate", qty: 2, board: "sideboard" }),
    ]);
    expect(parsed.ignoredLineCount).toBe(4);
  });

  it("supports Arena headers, blank-line sideboard separation and split-card names", () => {
    const parsed = parseDecklist(
      [
        "About",
        "Name Test Deck",
        "Commander",
        "1 Alela, Artful Provocateur",
        "Deck",
        "1 Fire // Ice",
        "1 Æther Vial",
        "",
        "1 Negate",
        "Sideboard",
        "1 Counterspell",
      ].join("\n"),
    );
    expect(parsed.entries).toEqual([
      expect.objectContaining({ name: "Alela, Artful Provocateur", board: "commander" }),
      expect.objectContaining({ name: "Fire // Ice", board: "main" }),
      expect.objectContaining({ name: "Æther Vial", board: "main" }),
      expect.objectContaining({ name: "Negate", board: "sideboard" }),
      expect.objectContaining({ name: "Counterspell", board: "sideboard" }),
    ]);
  });

  it("merges duplicates but retains each source line and raw input", () => {
    const parsed = parseDecklist("2 Swamp\n2x Swamp");
    expect(parsed.entries).toHaveLength(1);
    expect(parsed.entries[0]).toMatchObject({
      qty: 4,
      lineNumbers: [1, 2],
      rawLines: ["2 Swamp", "2x Swamp"],
    });
  });

  it("accepts CSV entries and reports invalid quantities and malformed CSV", () => {
    const parsed = parseDecklist('2,"Sol Ring",C21,263\n0 Island\n"unclosed,2');
    expect(parsed.entries).toHaveLength(1);
    expect(parsed.entries[0]).toMatchObject({
      name: "Sol Ring",
      qty: 2,
      setCode: "C21",
      collectorNumber: "263",
    });
    expect(parsed.diagnostics.map((diagnostic) => diagnostic.code)).toEqual([
      "quantity-out-of-range",
      "invalid-line",
    ]);
  });

  it("allows disabling blank-line sideboard inference", () => {
    const parsed = parseDecklist("1 Island\n\n1 Mountain", { blankLineStartsSideboard: false });
    expect(parsed.entries.every((entry) => entry.board === "main")).toBe(true);
  });

  it("normalizes accents, ligatures, curly quotes and split separators", () => {
    expect(normalizeCardName("Æther Vïal // Lórien's Rëvealed”")).toBe(
      "aether vial // lorien's revealed\"",
    );
  });
});
