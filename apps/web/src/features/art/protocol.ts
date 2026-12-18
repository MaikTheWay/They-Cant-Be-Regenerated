import { type CatalogPrinting, normalizeCardName } from "@they-cant-be-regenerated/domain";

export const IMPORT_KEY = "tcbr.import.v1";
export const ART_KEY = "tcbr.art.v1";
export interface SavedImport {
  original: string;
  source: string;
  ignoredIds: string[];
  overrides: Record<string, string>;
}
export interface ArtChoice {
  printingId: string;
  finish?: string;
  imageId?: string;
  face?: number;
}
export interface ArtState {
  choices: Record<string, ArtChoice>;
}
export interface DeckCard {
  identity: string;
  name: string;
  quantity: number;
  board: string;
  foil: boolean;
  setCode?: string;
  collectorNumber?: string;
  printings: CatalogPrinting[];
}

export function readImport(): SavedImport {
  try {
    const v = JSON.parse(localStorage.getItem(IMPORT_KEY) ?? "null") as Partial<SavedImport> | null;
    return {
      original: typeof v?.original === "string" ? v.original : "",
      source: typeof v?.source === "string" ? v.source : "",
      ignoredIds: Array.isArray(v?.ignoredIds)
        ? v.ignoredIds.filter((x): x is string => typeof x === "string")
        : [],
      overrides: v?.overrides && typeof v.overrides === "object" ? v.overrides : {},
    };
  } catch {
    return { original: "", source: "", ignoredIds: [], overrides: {} };
  }
}
export function readArt(): ArtState {
  try {
    const v = JSON.parse(localStorage.getItem(ART_KEY) ?? "null") as Partial<ArtState> | null;
    return v?.choices && typeof v.choices === "object" ? { choices: v.choices } : { choices: {} };
  } catch {
    return { choices: {} };
  }
}
export type ArtWorkerRequest = { type: "load"; imported: SavedImport } | { type: "cancel" };
export type ArtWorkerResponse =
  | { type: "progress"; loaded: number; total?: number }
  | { type: "ready"; deck: DeckCard[]; tokens: CatalogPrinting[] }
  | { type: "error"; message: string };

/** Keep only deck printings and actual token printings; never return the catalog index. */
export function resolveDeckAndTokens(imported: SavedImport, catalog: CatalogPrinting[]) {
  const deck = resolveDeck(imported, catalog);
  const tokenIds = new Set(
    deck.flatMap((card) => card.printings.flatMap((p) => p.relatedTokens.map((t) => t.id))),
  );
  const tokens = catalog.filter((printing) => tokenIds.has(printing.id));
  return { deck, tokens };
}
export function resolveDeck(imported: SavedImport, catalog: CatalogPrinting[]): DeckCard[] {
  const ignored = new Set(imported.ignoredIds);
  const parsed = parseSavedDeck(imported.original);
  const byName = new Map<string, CatalogPrinting[]>();
  for (const p of catalog) {
    const key = normalizeCardName(p.name);
    const group = byName.get(key) ?? [];
    group.push(p);
    byName.set(key, group);
  }
  return parsed
    .filter((line) => !ignored.has(line.id))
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
}

import { parseDecklist } from "@they-cant-be-regenerated/deck-parser";

function parseSavedDeck(text: string) {
  return text ? parseDecklist(text).entries : [];
}

export function magicImageType(file: File): Promise<"image/png" | "image/jpeg" | "image/webp"> {
  return file
    .slice(0, 16)
    .arrayBuffer()
    .then((buffer) => {
      const b = new Uint8Array(buffer);
      if (
        b[0] === 0x89 &&
        b[1] === 0x50 &&
        b[2] === 0x4e &&
        b[3] === 0x47 &&
        b[4] === 0x0d &&
        b[5] === 0x0a &&
        b[6] === 0x1a &&
        b[7] === 0x0a
      )
        return "image/png";
      if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
      if (
        String.fromCharCode(...b.slice(0, 4)) === "RIFF" &&
        String.fromCharCode(...b.slice(8, 12)) === "WEBP"
      )
        return "image/webp";
      throw new Error("Arquivo inválido: use PNG, JPEG ou WebP com assinatura reconhecida.");
    });
}
export const MAX_IMAGE_SIDE = 8192;
export const MAX_IMAGE_PIXELS = 16_000_000;

export function readImageDimensions(
  data: Uint8Array,
  type: "image/png" | "image/jpeg" | "image/webp",
) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const u24le = (offset: number) =>
    view.getUint8(offset) | (view.getUint8(offset + 1) << 8) | (view.getUint8(offset + 2) << 16);
  let width = 0;
  let height = 0;
  if (type === "image/png") {
    if (data.length < 24) throw new Error("Cabeçalho PNG incompleto.");
    width = view.getUint32(16, false);
    height = view.getUint32(20, false);
  } else if (type === "image/jpeg") {
    let offset = 2;
    while (offset + 4 <= data.length) {
      if (data[offset] !== 0xff) {
        offset++;
        continue;
      }
      while (data[offset] === 0xff) offset++;
      const marker = data[offset++];
      if (marker === undefined) break;
      if (marker === 0xda || marker === 0xd9) break;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue;
      if (offset + 2 > data.length) break;
      const length = view.getUint16(offset, false);
      if (length < 2 || offset + length > data.length) throw new Error("Segmento JPEG inválido.");
      const isSof = [
        0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
      ].includes(marker ?? -1);
      if (isSof) {
        if (length < 7) throw new Error("Cabeçalho JPEG incompleto.");
        height = view.getUint16(offset + 3, false);
        width = view.getUint16(offset + 5, false);
        break;
      }
      offset += length;
    }
  } else {
    if (data.length < 21) throw new Error("Cabeçalho WebP incompleto.");
    let offset = 12;
    while (offset + 8 <= data.length) {
      const chunk = String.fromCharCode(...data.subarray(offset, offset + 4));
      const size = view.getUint32(offset + 4, true);
      const start = offset + 8;
      if (size < 0 || start + size > data.length) throw new Error("Chunk WebP inválido.");
      if (chunk === "VP8X" && size >= 10) {
        width = u24le(start + 4) + 1;
        height = u24le(start + 7) + 1;
        break;
      }
      if (
        chunk === "VP8 " &&
        size >= 10 &&
        data[start + 3] === 0x9d &&
        data[start + 4] === 0x01 &&
        data[start + 5] === 0x2a
      ) {
        width = view.getUint16(start + 6, true) & 0x3fff;
        height = view.getUint16(start + 8, true) & 0x3fff;
        break;
      }
      if (chunk === "VP8L" && size >= 5 && data[start] === 0x2f) {
        width = 1 + view.getUint8(start + 1) + ((view.getUint8(start + 2) & 0x3f) << 8);
        height =
          1 +
          ((view.getUint8(start + 2) & 0xc0) >> 6) +
          (view.getUint8(start + 3) << 2) +
          ((view.getUint8(start + 4) & 0x0f) << 10);
        break;
      }
      offset = start + size + (size % 2);
    }
  }
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1) {
    throw new Error("Não foi possível verificar as dimensões da imagem.");
  }
  if (width > MAX_IMAGE_SIDE || height > MAX_IMAGE_SIDE || width * height > MAX_IMAGE_PIXELS) {
    throw new Error(
      `Imagem acima do limite: máximo ${MAX_IMAGE_SIDE} px por lado e ${MAX_IMAGE_PIXELS / 1_000_000} megapixels.`,
    );
  }
  return { width, height };
}
export async function sanitizeImage(
  file: File,
): Promise<{ blob: Blob; width: number; height: number }> {
  if (file.size > 15 * 1024 * 1024) throw new Error("A imagem deve ter no máximo 15 MB.");
  const type = await magicImageType(file);
  const bytes = new Uint8Array(await file.arrayBuffer());
  readImageDimensions(bytes, type);
  const bitmap = await createImageBitmap(new Blob([bytes], { type }));
  try {
    if (
      bitmap.width > MAX_IMAGE_SIDE ||
      bitmap.height > MAX_IMAGE_SIDE ||
      bitmap.width * bitmap.height > MAX_IMAGE_PIXELS
    ) {
      throw new Error("A imagem decodificada excede o limite seguro de dimensões.");
    }
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas indisponível para recodificar a imagem.");
    context.drawImage(bitmap, 0, 0);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (value) => (value ? resolve(value) : reject(new Error("Falha ao recodificar imagem."))),
        "image/png",
      ),
    );
    return { blob, width: bitmap.width, height: bitmap.height };
  } finally {
    bitmap.close();
  }
}
const DB_NAME = "tcbr-art-v1";
export function storeImage(id: string, blob: Blob): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("images");
    request.onerror = () => reject(request.error ?? new Error("IndexedDB indisponível"));
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction("images", "readwrite");
      tx.objectStore("images").put(blob, id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        const error = tx.error;
        db.close();
        reject(error ?? new Error("Falha de quota no armazenamento de imagens."));
      };
    };
  });
}
export function getImage(id: string): Promise<Blob | undefined> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("images");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const get = db.transaction("images").objectStore("images").get(id);
      get.onsuccess = () => {
        db.close();
        resolve(get.result as Blob | undefined);
      };
      get.onerror = () => {
        db.close();
        reject(get.error);
      };
    };
  });
}
