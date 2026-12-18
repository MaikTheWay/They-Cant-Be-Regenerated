import { gzipSync } from "node:zlib";
import type { CatalogPrinting } from "@they-cant-be-regenerated/domain";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveCatalogStream } from "./art.worker-stream";

const printing = (id: string, name: string, extras: Partial<CatalogPrinting> = {}) =>
  ({
    id,
    oracleId: id,
    name,
    set: "tst",
    setName: "Test",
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
    colorIdentity: [],
    typeLine: "Creature",
    oracleText: "",
    legalCommander: "legal" as const,
    faces: [{ name, images: { normal: "/card.jpg" } }],
    relatedTokens: [],
    ...extras,
  }) as CatalogPrinting;
async function gzipResponse(lines: unknown[]) {
  const compressed = gzipSync(lines.map((line) => JSON.stringify(line)).join("\n") + "\n");
  return new Response(new Uint8Array(compressed));
}
const imported = {
  original: "1 Front Face",
  source: "paste" as const,
  ignoredIds: [],
  overrides: {},
};
afterEach(() => vi.restoreAllMocks());

describe("streaming art catalog resolver", () => {
  it("retains only matched deck rows, resolves by front face, and finds an earlier related token on pass two", async () => {
    const token = printing("token-1", "Soldier Token");
    const doubleFaced = printing("dfc-1", "Front Face // Back Face", {
      faces: [
        { name: "Front Face", images: { normal: "/front.jpg" } },
        { name: "Back Face", images: { normal: "/back.jpg" } },
      ],
      relatedTokens: [{ id: token.id, name: token.name }],
    });
    // This valid JSON is intentionally schema-invalid: it must be parsed as a line, but never validated/stored.
    const unrelated = { id: "irrelevant", name: "Entirely Unrelated" };
    const fetcher = vi.fn(async () => gzipResponse([token, unrelated, doubleFaced]));
    const result = await resolveCatalogStream(imported, {
      fetcher,
      isCancelled: () => false,
      onProgress: () => {},
    });
    expect(result.deck).toHaveLength(1);
    expect(result.deck[0]?.printings.map((p) => p.id)).toEqual(["dfc-1"]);
    expect(result.tokens.map((p) => p.id)).toEqual(["token-1"]);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("does not schema-validate or retain unrelated records", async () => {
    const selected = printing("match", "Front Face");
    const fetcher = vi.fn(async () => gzipResponse([{ totally: "unrelated" }, selected]));
    const result = await resolveCatalogStream(imported, {
      fetcher,
      isCancelled: () => false,
      onProgress: () => {},
    });
    expect(result.deck[0]?.printings).toEqual([selected]);
    expect(result.tokens).toEqual([]);
  });
});
