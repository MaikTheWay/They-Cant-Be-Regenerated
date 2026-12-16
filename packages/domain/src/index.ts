import { z } from "zod";

export const BoardSchema = z.enum(["commander", "main", "sideboard", "tokens", "companion"]);
export type Board = z.infer<typeof BoardSchema>;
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

export const CardFaceSchema = z.object({
  name: z.string(),
  images: z.record(z.string(), z.string()),
});

export const RelatedTokenSchema = z.object({ id: z.string(), name: z.string() });

export const CatalogPrintingSchema = z.object({
  id: z.string().min(1),
  oracleId: z.string(),
  name: z.string().min(1),
  set: z.string(),
  setName: z.string(),
  collectorNumber: z.string(),
  lang: z.string(),
  layout: z.string(),
  frame: z.string(),
  borderColor: z.string(),
  fullArt: z.boolean(),
  promo: z.boolean(),
  digital: z.boolean(),
  finishes: z.array(z.string()),
  releasedAt: z.string().nullable(),
  colorIdentity: z.array(z.string()),
  typeLine: z.string(),
  oracleText: z.string(),
  legalCommander: z.enum(["legal", "not_legal", "banned", "restricted"]),
  faces: z.array(CardFaceSchema),
  relatedTokens: z.array(RelatedTokenSchema),
});
export type CatalogPrinting = z.infer<typeof CatalogPrintingSchema>;

export const ParsedDeckLineSchema = z.object({
  id: z.string().min(1),
  qty: z.number().int().min(1).max(999),
  name: z.string().min(1),
  normalizedName: z.string().min(1),
  setCode: z.string().optional(),
  collectorNumber: z.string().optional(),
  foil: z.boolean(),
  board: BoardSchema,
  lineNumbers: z.array(z.number().int().positive()).min(1),
  rawLines: z.array(z.string()).min(1),
});
export type ParsedDeckLine = z.infer<typeof ParsedDeckLineSchema>;

export function normalizeCardName(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[æÆ]/g, "ae")
    .replace(/[œŒ]/g, "oe")
    .replace(/[’‘`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s*\/\/\s*/g, " // ")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("en-US");
}
