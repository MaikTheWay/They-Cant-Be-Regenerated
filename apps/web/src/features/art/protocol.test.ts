import type { CatalogPrinting } from "@they-cant-be-regenerated/domain";
import { afterEach, describe, expect, it } from "vitest";
import {
  type ArtWorkerRequest,
  type ArtWorkerResponse,
  MAX_IMAGE_PIXELS,
  magicImageType,
  readImageDimensions,
  readImport,
  resolveDeck,
  resolveDeckAndTokens,
} from "./protocol";

afterEach(() => localStorage.clear());
const printing = {
  id: "p1",
  oracleId: "o1",
  name: "Test Card",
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
  legalCommander: "legal",
  faces: [{ name: "Test Card", images: { normal: "/normal.jpg" } }],
  relatedTokens: [],
} as CatalogPrinting;
describe("art protocol", () => {
  it("reads the M2 saved deck, applies overrides, and excludes ignored rows", () => {
    localStorage.setItem(
      "tcbr.import.v1",
      JSON.stringify({
        original: "2 Test Card\n1 Other",
        source: "paste",
        ignoredIds: ["2:other"],
        overrides: { "1:test card": "Test Card" },
      }),
    );
    const saved = readImport();
    const rows = resolveDeck(saved, [printing]);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.name).toBe("Test Card");
    expect(rows[0]?.quantity).toBe(2);
  });
  it("accepts image magic bytes, not a spoofed MIME label", async () => {
    expect(
      await magicImageType(
        new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], "x.bin", {
          type: "text/plain",
        }),
      ),
    ).toBe("image/png");
    await expect(
      magicImageType(new File(["not an image"], "x.png", { type: "image/png" })),
    ).rejects.toThrow(/Arquivo inválido/);
  });
  it("checks image pixel limits from the PNG header before decoding", () => {
    const pngHeader = (width: number, height: number) => {
      const bytes = new Uint8Array(24);
      bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      const view = new DataView(bytes.buffer);
      view.setUint32(16, width, false);
      view.setUint32(20, height, false);
      return bytes;
    };
    expect(readImageDimensions(pngHeader(3000, 4000), "image/png")).toEqual({
      width: 3000,
      height: 4000,
    });
    expect(() => readImageDimensions(pngHeader(5000, 4000), "image/png")).toThrow(/limite/);
    expect(MAX_IMAGE_PIXELS).toBe(16_000_000);
    expect(() => readImageDimensions(new Uint8Array(8), "image/png")).toThrow(/incompleto/);
  });
  it("reads JPEG SOF and WebP VP8L dimensions without decoding the image", () => {
    const jpeg = new Uint8Array([
      0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x40, 0x00, 0x20, 0x03, 0x01, 0x11, 0x00,
      0x02, 0x11, 0x00, 0x03, 0x11, 0x00,
    ]);
    expect(readImageDimensions(jpeg, "image/jpeg")).toEqual({ width: 32, height: 64 });

    const webp = new Uint8Array(25);
    webp.set([0x52, 0x49, 0x46, 0x46], 0);
    webp.set([0x57, 0x45, 0x42, 0x50], 8);
    webp.set([0x56, 0x50, 0x38, 0x4c], 12);
    new DataView(webp.buffer).setUint32(16, 5, true);
    webp.set([0x2f, 31, 192, 15, 0], 20);
    expect(readImageDimensions(webp, "image/webp")).toEqual({ width: 32, height: 64 });
    expect(() => readImageDimensions(new Uint8Array(20), "image/webp")).toThrow(/incompleto/);
  });
  it("resolves relatedTokens as printing IDs and returns the actual token printing", () => {
    const source = { ...printing, relatedTokens: [{ id: "token-printing-1", name: "Soldier" }] };
    const token = {
      ...printing,
      id: "token-printing-1",
      name: "Soldier",
      oracleId: "token-oracle",
    };
    const result = resolveDeckAndTokens(
      { original: "1 Test Card", source: "paste", ignoredIds: [], overrides: {} },
      [source, token],
    );
    expect(result.deck).toHaveLength(1);
    expect(result.tokens.map((p) => p.id)).toEqual(["token-printing-1"]);
  });
  it("defines cancellable load and progress/ready/error worker messages", () => {
    const load: ArtWorkerRequest = {
      type: "load",
      imported: { original: "", source: "paste", ignoredIds: [], overrides: {} },
    };
    const cancel: ArtWorkerRequest = { type: "cancel" };
    const response: ArtWorkerResponse = { type: "progress", loaded: 1000 };
    expect(load.type).toBe("load");
    expect(cancel.type).toBe("cancel");
    expect(response.type).toBe("progress");
  });
});
