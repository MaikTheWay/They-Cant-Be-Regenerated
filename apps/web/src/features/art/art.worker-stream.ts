import { parseDecklist } from "@they-cant-be-regenerated/deck-parser";
import {
  type CatalogPrinting,
  CatalogPrintingSchema,
  normalizeCardName,
} from "@they-cant-be-regenerated/domain";
import type { DeckCard, SavedImport } from "./protocol";

export type CatalogFetch = (url: string) => Promise<Response>;
type Options = {
  fetcher: CatalogFetch;
  isCancelled: () => boolean;
  onProgress: (loaded: number) => void;
};

function resolve(imported: SavedImport, selected: CatalogPrinting[]) {
  const ignored = new Set(imported.ignoredIds);
  const byName = new Map<string, CatalogPrinting[]>();
  for (const p of selected) {
    for (const name of [p.name, p.faces[0]?.name].filter((n): n is string => Boolean(n))) {
      const key = normalizeCardName(name);
      const group = byName.get(key) ?? [];
      if (!group.some((item) => item.id === p.id)) group.push(p);
      byName.set(key, group);
    }
  }
  const deck: DeckCard[] = parseDecklist(imported.original)
    .entries.filter((line) => !ignored.has(line.id))
    .flatMap((line) => {
      const name = imported.overrides[line.id] ?? line.name;
      const all = byName.get(normalizeCardName(name)) ?? [];
      const exact =
        line.setCode && line.collectorNumber
          ? all.filter(
              (p) =>
                p.set.toLowerCase() === line.setCode?.toLowerCase() &&
                p.collectorNumber === line.collectorNumber,
            )
          : [];
      const printings = (exact.length ? exact : all).sort(
        (a, b) =>
          (b.lang === "en" ? 1 : 0) - (a.lang === "en" ? 1 : 0) ||
          (b.releasedAt ?? "").localeCompare(a.releasedAt ?? ""),
      );
      return printings.length
        ? [
            {
              identity: line.id,
              name,
              quantity: line.qty,
              board: line.board,
              foil: line.foil,
              ...(line.setCode ? { setCode: line.setCode } : {}),
              ...(line.collectorNumber ? { collectorNumber: line.collectorNumber } : {}),
              printings,
            },
          ]
        : [];
    });
  return {
    deck,
    tokenIds: new Set(
      deck.flatMap((card) => card.printings.flatMap((p) => p.relatedTokens.map((t) => t.id))),
    ),
  };
}

async function scan(
  url: string,
  optional: boolean,
  match: (raw: unknown) => boolean,
  onRecord: (record: CatalogPrinting) => void,
  options: Options,
): Promise<void> {
  const response = await options.fetcher(url);
  if (response.status === 404 && !optional) throw new Error("CATALOG_ASSET_MISSING");
  if (optional && response.status === 404) return;
  if (!response.ok || !response.body) {
    if (optional) return;
    throw new Error(`Catálogo local indisponível (${response.status}).`);
  }
  if (!("DecompressionStream" in globalThis))
    throw new Error("Este navegador não oferece descompressão gzip local.");
  const reader = response.body.pipeThrough(new DecompressionStream("gzip")).getReader();
  const decoder = new TextDecoder();
  let pending = "";
  let loaded = 0;
  const processLine = (text: string) => {
    loaded++;
    if (loaded % 1000 === 0) options.onProgress(loaded);
    if (options.isCancelled()) return;
    const raw: unknown = JSON.parse(text);
    if (match(raw)) onRecord(CatalogPrintingSchema.parse(raw));
  };
  try {
    while (true) {
      if (options.isCancelled()) {
        await reader.cancel();
        return;
      }
      const { value, done } = await reader.read();
      if (done) break;
      pending += decoder.decode(value, { stream: true });
      while (true) {
        const newline = pending.indexOf("\n");
        if (newline < 0) break;
        if (options.isCancelled()) {
          await reader.cancel();
          return;
        }
        const line = pending.slice(0, newline).trim();
        pending = pending.slice(newline + 1);
        if (line) processLine(line);
      }
    }
    pending += decoder.decode();
    if (pending.trim() && !options.isCancelled()) processLine(pending.trim());
    if (loaded % 1000 !== 0) options.onProgress(loaded);
  } catch (error) {
    if (options.isCancelled()) {
      await reader.cancel();
      return;
    }
    throw error;
  } finally {
    reader.releaseLock();
  }
}

export async function resolveCatalogStream(imported: SavedImport, options: Options) {
  const candidates = new Set(
    parseDecklist(imported.original)
      .entries.filter((line) => !new Set(imported.ignoredIds).has(line.id))
      .map((line) => normalizeCardName(imported.overrides[line.id] ?? line.name)),
  );
  const selected = new Map<string, CatalogPrinting>();
  const tokenRecords = new Map<string, CatalogPrinting>();
  const firstPass = (url: string, optional = false) =>
    scan(
      url,
      optional,
      (raw) => {
        if (!raw || typeof raw !== "object") return false;
        const value = raw as { name?: unknown; faces?: { name?: unknown }[] };
        return (
          (typeof value.name === "string" && candidates.has(normalizeCardName(value.name))) ||
          (typeof value.faces?.[0]?.name === "string" &&
            candidates.has(normalizeCardName(value.faces[0].name)))
        );
      },
      (record) => selected.set(record.id, record),
      options,
    );
  const primary = "/catalog/all-printings-slim.jsonl.gz.bin";
  let sources: string[];
  try {
    await firstPass(primary);
    sources = [primary];
  } catch (error) {
    if (!(error instanceof Error) || error.message !== "CATALOG_ASSET_MISSING") throw error;
    const base = "/catalog/catalog-slim.jsonl.gz.bin";
    const translated = "/catalog/translated-printings-slim.jsonl.gz.bin";
    await firstPass(base);
    if (options.isCancelled()) return { deck: [], tokens: [] };
    await firstPass(translated, true);
    sources = [base, translated];
  }
  if (options.isCancelled()) return { deck: [], tokens: [] };
  const result = resolve(imported, [...selected.values()]);
  if (result.tokenIds.size) {
    for (const url of sources) {
      if (options.isCancelled()) return { deck: [], tokens: [] };
      await scan(
        url,
        url.endsWith("translated-printings-slim.jsonl.gz.bin"),
        (raw) =>
          Boolean(
            raw &&
              typeof raw === "object" &&
              typeof (raw as { id?: unknown }).id === "string" &&
              result.tokenIds.has((raw as { id: string }).id),
          ),
        (record) => tokenRecords.set(record.id, record),
        options,
      );
    }
  }
  if (options.isCancelled()) return { deck: [], tokens: [] };
  return {
    deck: result.deck,
    tokens: [...result.tokenIds].flatMap((id) => {
      const token = tokenRecords.get(id);
      return token ? [token] : [];
    }),
  };
}
