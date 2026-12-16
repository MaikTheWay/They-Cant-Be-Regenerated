export type Board = "commander" | "main" | "sideboard" | "tokens";
export type PaperSize = "A4" | "Letter";
export interface DeckEntry {
  id: string;
  oracleId: string;
  printingId: string;
  qty: number;
  board: Board;
  customImageId?: string;
  notes?: string;
}
export interface CatalogPrinting {
  id: string;
  oracleId: string;
  name: string;
  set: string;
  setName: string;
  collectorNumber: string;
  lang: string;
  layout: string;
  frame: string;
  borderColor: string;
  fullArt: boolean;
  promo: boolean;
  digital: boolean;
  finishes: string[];
  releasedAt: string;
  colorIdentity: string[];
  typeLine: string;
  oracleText: string;
  legalCommander: "legal" | "not_legal" | "banned" | "restricted";
  faces: Array<{ name: string; images: Record<string, string> }>;
  relatedTokens: Array<{ id: string; name: string }>;
}
