import { describe, expect, it } from "vitest";
import type { Board, CatalogPrinting, DeckEntry, PaperSize } from "./index";

describe("domain contracts", () => {
  it("exposes the supported boards and paper sizes as compile-time contracts", () => {
    const board: Board = "commander";
    const paper: PaperSize = "A4";
    const entry: DeckEntry = {
      id: "entry-1",
      oracleId: "oracle-1",
      printingId: "print-1",
      qty: 1,
      board,
    };
    const printing: Pick<CatalogPrinting, "id" | "name" | "lang"> = {
      id: "print-1",
      name: "Island",
      lang: "en",
    };
    expect([entry.board, paper, printing.name]).toEqual(["commander", "A4", "Island"]);
  });
});
