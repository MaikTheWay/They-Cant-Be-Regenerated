import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import {
  type CatalogPrinting,
  CatalogPrintingSchema,
  type DeckEntry,
  normalizeCardName,
  type ParsedDeckLine,
} from "@they-cant-be-regenerated/domain";

export { normalizeCardName };
export type ResolveOptions = { setCode?: string; collectorNumber?: string; faceName?: string };
export type Resolution =
  | { kind: "exact"; printing: CatalogPrinting }
  | { kind: "suggestions"; suggestions: CatalogPrinting[] }
  | { kind: "not-found" };
export type CommanderDeckLine = Pick<ParsedDeckLine, "name" | "qty" | "board"> & {
  colorIdentity?: string[];
  legalCommander?: string;
  typeLine?: string;
  oracleText?: string;
};
export type ValidationDeck = {
  lines: CommanderDeckLine[];
  commanderColorIdentity?: string[];
  commander?: CatalogPrinting;
};
export type ValidationWarning = { code: string; message: string; line?: string };

function grams(value: string): Set<string> {
  const s = `  ${value} `;
  const out = new Set<string>();
  for (let i = 0; i + 3 <= s.length; i++) out.add(s.slice(i, i + 3));
  return out;
}
function similarity(a: string, b: string): number {
  const ga = grams(a),
    gb = grams(b);
  let common = 0;
  for (const g of ga) if (gb.has(g)) common++;
  return (2 * common) / (ga.size + gb.size || 1);
}
function damerau(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i ? j || i : j)),
  );
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i]![j] = Math.min(
        d[i - 1]![j]! + 1,
        d[i]![j - 1]! + 1,
        d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1);
    }
  return d[a.length]![b.length]!;
}
function preference(c: CatalogPrinting): number {
  return (
    (c.lang === "en" ? 16 : 0) +
    (!c.digital ? 8 : 0) +
    (!c.promo ? 4 : 0) +
    (c.borderColor.toLowerCase() !== "silver" ? 2 : 0)
  );
}
function newest(c: CatalogPrinting): number {
  return c.releasedAt ? Date.parse(c.releasedAt) || 0 : 0;
}
export function selectPrinting(cards: readonly CatalogPrinting[]): CatalogPrinting | undefined {
  return [...cards].sort(
    (a, b) => preference(b) - preference(a) || newest(b) - newest(a) || a.id.localeCompare(b.id),
  )[0];
}
export class CardCatalog {
  private readonly byName = new Map<string, CatalogPrinting[]>();
  constructor(cards: Iterable<CatalogPrinting>) {
    for (const c of cards) {
      const key = normalizeCardName(c.name);
      const list = this.byName.get(key) ?? [];
      list.push(c);
      this.byName.set(key, list);
    }
  }
  get size(): number {
    let n = 0;
    for (const group of this.byName.values()) n += group.length;
    return n;
  }
  resolve(name: string, options: ResolveOptions = {}): Resolution {
    const normalized = normalizeCardName(name);
    if (options.setCode && options.collectorNumber) {
      const scoped = (this.byName.get(normalized) ?? []).filter(
        (c) =>
          c.set.toLowerCase() === options.setCode!.toLowerCase() &&
          c.collectorNumber === options.collectorNumber,
      );
      const found = selectPrinting(scoped);
      if (found) return { kind: "exact", printing: found };
    }
    const exact = this.byName.get(normalized) ?? [];
    if (exact.length) return { kind: "exact", printing: selectPrinting(exact)! };
    if (options.faceName) {
      const face = [...this.byName.values()]
        .flat()
        .filter(
          (c) =>
            c.faces[0] &&
            normalizeCardName(c.faces[0].name) === normalizeCardName(options.faceName!),
        );
      if (face.length) return { kind: "exact", printing: selectPrinting(face)! };
    }
    if (!normalized) return { kind: "not-found" };
    const suggestions = [...this.byName.entries()]
      .map(([key, cards]) => ({
        key,
        cards,
        score: similarity(normalized, key),
        distance: damerau(normalized, key),
      }))
      .filter(
        (x) => x.score >= 0.12 || x.distance <= Math.max(2, Math.floor(normalized.length / 4)),
      )
      .sort((a, b) => b.score - a.score || a.distance - b.distance || a.key.localeCompare(b.key))
      .slice(0, 5)
      .map((x) => selectPrinting(x.cards)!);
    return suggestions.length ? { kind: "suggestions", suggestions } : { kind: "not-found" };
  }
  all(): CatalogPrinting[] {
    return [...this.byName.values()].flat();
  }
}
export function validateCommanderDeck(deck: ValidationDeck): ValidationWarning[] {
  const warnings: ValidationWarning[] = [],
    entries = deck.lines;
  const total = entries.reduce((n, e) => n + e.qty, 0);
  if (total !== 100)
    warnings.push({
      code: "deck-size",
      message: `Commander exige 100 cartas; encontrado ${total}.`,
    });
  const counts = new Map<string, number>();
  for (const e of entries) {
    const k = normalizeCardName(e.name);
    counts.set(k, (counts.get(k) ?? 0) + e.qty);
  }
  for (const [name, qty] of counts) {
    const line = entries.find((e) => normalizeCardName(e.name) === name)!;
    const basic =
      /^(Plains|Island|Swamp|Mountain|Forest|Wastes)$/i.test(line.name) ||
      /\bBasic Land\b/i.test(line.typeLine ?? "");
    const ruleText = line.oracleText ?? "";
    const anyQty = /\bany number of cards named\b/i.test(ruleText);
    const cap = Number(ruleText.match(/\bup to (\d+) cards? named\b/i)?.[1] ?? 1);
    if (!basic && !anyQty && qty > cap)
      warnings.push({
        code: "singleton",
        message: `${line.name} excede o limite singleton (${cap}; encontrado ${qty}).`,
        line: line.name,
      });
  }
  for (const e of entries) {
    if (e.board === "commander" && !deck.commander)
      warnings.push({
        code: "commander-invalid",
        message: `Comandante não validado: ${e.name}.`,
        line: e.name,
      });
    if (deck.commanderColorIdentity && e.board !== "tokens") {
      const card = deck.commanderColorIdentity;
      // Caller may pass per-line identity through optional runtime metadata; without it, no false claims are made.
      const identity = e.colorIdentity;
      if (identity?.some((color) => !card.includes(color)))
        warnings.push({
          code: "color-identity",
          message: `${e.name} está fora da identidade de cor do comandante.`,
          line: e.name,
        });
    }
    const legal = e.legalCommander;
    if (legal && legal !== "legal")
      warnings.push({
        code: "legality",
        message: `${e.name} não é legal em Commander (${legal}).`,
        line: e.name,
      });
  }
  if (!deck.commander && !entries.some((e) => e.board === "commander"))
    warnings.push({
      code: "commander-invalid",
      message: "Nenhum comandante válido foi informado.",
    });
  return warnings;
}
export async function loadCatalogGzip(path: string): Promise<CardCatalog> {
  const data = gunzipSync(await readFile(path)).toString("utf8");
  const cards: CatalogPrinting[] = [];
  for (const [i, line] of data.split(/\r?\n/).entries())
    if (line.trim()) {
      try {
        cards.push(CatalogPrintingSchema.parse(JSON.parse(line)));
      } catch (error) {
        throw new Error(`Registro de catálogo inválido na linha ${i + 1}: ${String(error)}`);
      }
    }
  return new CardCatalog(cards);
}
