import type { ParseDiagnostic } from "@they-cant-be-regenerated/deck-parser";
export interface ImportRow {
  id: string;
  raw: string;
  quantity: number;
  name: string;
  matched: boolean;
  lineNumbers: number[];
}
export type ImportRequest =
  | { type: "load-catalog" }
  | { type: "parse"; requestId: number; text: string }
  | { type: "match-name"; requestId: number; rowId: string; name: string };
export type ImportResponse =
  | { type: "catalog-ready" }
  | { type: "catalog-error"; message: string }
  | { type: "parsed"; requestId: number; rows: ImportRow[]; diagnostics: ParseDiagnostic[] }
  | { type: "parse-error"; requestId: number; message: string }
  | { type: "match-result"; requestId: number; rowId: string; matched: boolean };
export const importWorkerUrl = new URL("./import.worker.ts", import.meta.url);
