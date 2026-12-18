/// <reference lib="webworker" />
import { parseDecklist } from "@they-cant-be-regenerated/deck-parser";
import type { ImportRequest, ImportResponse, ImportRow } from "./protocol";

const scope = self as DedicatedWorkerGlobalScope;
let catalogNames: Set<string> | null = null;
function normalize(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("en-US")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
async function loadCatalog() {
  try {
    const response = await fetch("/catalog/catalog-slim.jsonl.gz.bin", { cache: "force-cache" });
    if (!response.ok) throw new Error(`Catálogo indisponível (${response.status}).`);
    if (!("DecompressionStream" in self))
      throw new Error("Este navegador não oferece descompressão gzip local.");
    const stream = response.body?.pipeThrough(new DecompressionStream("gzip"));
    if (!stream) throw new Error("Resposta do catálogo vazia.");
    const text = await new Response(stream).text();
    const names = new Set<string>();
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue;
      try {
        const value: unknown = JSON.parse(line);
        if (typeof value === "object" && value !== null) {
          const record = value as Record<string, unknown>;
          const name = [record.name, record.name_en, record.card_name, record.title].find(
            (item) => typeof item === "string",
          );
          if (typeof name === "string" && name.trim()) names.add(normalize(name));
        }
      } catch {
        /* skip malformed catalog rows */
      }
    }
    if (!names.size)
      throw new Error("O catálogo foi carregado, mas não contém nomes reconhecíveis.");
    catalogNames = names;
    scope.postMessage({ type: "catalog-ready" } satisfies ImportResponse);
  } catch (error) {
    scope.postMessage({
      type: "catalog-error",
      message: error instanceof Error ? error.message : "Falha ao carregar o catálogo local.",
    } satisfies ImportResponse);
  }
}
scope.onmessage = (event: MessageEvent<ImportRequest>) => {
  const message = event.data;
  if (message.type === "load-catalog") {
    void loadCatalog();
    return;
  }
  if (message.type === "match-name") {
    scope.postMessage({
      type: "match-result",
      requestId: message.requestId,
      rowId: message.rowId,
      matched: catalogNames?.has(normalize(message.name)) ?? false,
    } satisfies ImportResponse);
    return;
  }
  try {
    const parsed = parseDecklist(message.text);
    const rows: ImportRow[] = parsed.entries.map((entry) => ({
      id: entry.id,
      raw: entry.rawLines.join("\n"),
      quantity: entry.qty,
      name: entry.name,
      matched: catalogNames?.has(normalize(entry.name)) ?? false,
      lineNumbers: entry.lineNumbers,
    }));
    scope.postMessage({
      type: "parsed",
      requestId: message.requestId,
      rows,
      diagnostics: parsed.diagnostics,
    } satisfies ImportResponse);
  } catch (error) {
    scope.postMessage({
      type: "parse-error",
      requestId: message.requestId,
      message: error instanceof Error ? error.message : "Falha ao interpretar a lista.",
    } satisfies ImportResponse);
  }
};
