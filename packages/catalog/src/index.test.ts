import { access } from "node:fs/promises";
import type { CatalogPrinting } from "@they-cant-be-regenerated/domain";
import { describe, expect, it } from "vitest";
import { CardCatalog, selectPrinting, validateCommanderDeck } from "./index";

const card = (overrides: Partial<CatalogPrinting> = {}): CatalogPrinting => ({
  id: "id",
  oracleId: "oracle",
  name: "Alpha Wolf",
  set: "abc",
  setName: "Set",
  collectorNumber: "1",
  lang: "en",
  layout: "normal",
  frame: "2015",
  borderColor: "black",
  fullArt: false,
  promo: false,
  digital: false,
  finishes: ["nonfoil"],
  releasedAt: "2024-01-01",
  colorIdentity: ["G"],
  typeLine: "Creature",
  oracleText: "",
  legalCommander: "legal",
  faces: [{ name: "Alpha Wolf", images: {} }],
  relatedTokens: [],
  ...overrides,
});
describe("catalog index", () => {
  it("resolves set+collector then exact name and chooses preferred recent printing", () => {
    const old = card({ id: "old", set: "xyz", releasedAt: "2020-01-01" }),
      digital = card({ id: "digital", digital: true, releasedAt: "2025-01-01" }),
      latest = card({ id: "latest", set: "abc", releasedAt: "2025-01-01" });
    const index = new CardCatalog([old, digital, latest]);
    expect(index.resolve("alpha wolf", { setCode: "xyz", collectorNumber: "1" })).toMatchObject({
      kind: "exact",
      printing: { id: "old" },
    });
    expect(index.resolve("ALPHA WOLF")).toMatchObject({
      kind: "exact",
      printing: { id: "latest" },
    });
  });
  it("returns fuzzy suggestions without choosing one and supports exact face lookup", () => {
    const index = new CardCatalog([
      card(),
      card({ id: "two", name: "Other Card", faces: [{ name: "Second Face", images: {} }] }),
    ]);
    expect(index.resolve("Alfa Wolf").kind).toBe("suggestions");
    expect(index.resolve("ignored", { faceName: "Second Face" })).toMatchObject({
      kind: "exact",
      printing: { id: "two" },
    });
  });
  it("emits Commander warnings for size, singleton and missing commander", () => {
    const warnings = validateCommanderDeck({
      lines: [{ name: "Alpha Wolf", qty: 2, board: "main" }],
    });
    expect(warnings.map((x) => x.code)).toEqual(
      expect.arrayContaining(["deck-size", "singleton", "commander-invalid"]),
    );
  });
  it("prefers non-digital, non-promo, non-silver and English", () => {
    expect(
      selectPrinting([card({ id: "silver", borderColor: "silver" }), card({ id: "preferred" })])
        ?.id,
    ).toBe("preferred");
  });
  it("benchmarks 100 real resolutions when the slim catalog is available", async () => {
    const direct = `${process.cwd()}/.m0-data/catalog-slim.jsonl.gz.bin`;
    const path = await access(direct)
      .then(() => direct)
      .catch(() => `${process.cwd()}/../../.m0-data/catalog-slim.jsonl.gz.bin`);
    try {
      await access(path);
    } catch {
      return;
    }
    const { loadCatalogGzip } = await import("./index");
    const index = await loadCatalogGzip(path);
    const names = [...new Set(index.all().map((c) => c.name))].slice(0, 100);
    const started = performance.now();
    for (const name of names) expect(index.resolve(name).kind).toBe("exact");
    console.info(
      `Catalog benchmark: ${names.length} real resolutions in ${(performance.now() - started).toFixed(2)} ms (${index.size} printings)`,
    );
    expect(names.length).toBe(100);
  }, 120_000);
});
