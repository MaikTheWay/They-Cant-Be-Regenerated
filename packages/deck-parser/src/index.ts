import {
  type Board,
  normalizeCardName,
  type ParsedDeckLine,
  ParsedDeckLineSchema,
} from "@they-cant-be-regenerated/domain";

export interface ParseOptions {
  blankLineStartsSideboard?: boolean;
  maxLines?: number;
}

export type ParseDiagnosticCode = "invalid-line" | "quantity-out-of-range" | "input-too-large";
export interface ParseDiagnostic {
  code: ParseDiagnosticCode;
  lineNumber: number;
  rawLine: string;
  message: string;
}
export interface ParsedDecklist {
  entries: ParsedDeckLine[];
  diagnostics: ParseDiagnostic[];
  ignoredLineCount: number;
}

const MAX_INPUT_CHARACTERS = 500_000;
const DEFAULT_MAX_LINES = 5_000;
const SECTION_HEADERS = new Map<string, Board>([
  ["commander", "commander"],
  ["commanders", "commander"],
  ["main", "main"],
  ["mainboard", "main"],
  ["deck", "main"],
  ["sideboard", "sideboard"],
  ["tokens", "tokens"],
  ["token", "tokens"],
  ["companion", "companion"],
]);

interface EntryParts {
  qty: number;
  name: string;
  setCode?: string;
  collectorNumber?: string;
  foil: boolean;
  board: Board;
}

function parseCsvFields(line: string): string[] | undefined {
  if (!line.includes(",")) return undefined;
  const fields: string[] = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"') {
      if (quoted && line[index + 1] === '"') {
        field += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === "," && !quoted) {
      fields.push(field.trim());
      field = "";
    } else {
      field += character;
    }
  }
  if (quoted) return undefined;
  fields.push(field.trim());
  return fields;
}

function parseCsvEntry(fields: string[], board: Board): EntryParts | undefined {
  if (fields.length < 2 || fields.length > 4) return undefined;
  const first = fields[0] ?? "";
  const second = fields[1] ?? "";
  let qty: number;
  let name: string;
  let extras: string[];
  if (/^\d+$/.test(first)) {
    qty = Number(first);
    name = second;
    extras = fields.slice(2);
  } else if (/^\d+$/.test(second)) {
    qty = Number(second);
    name = first;
    extras = fields.slice(2);
  } else {
    return undefined;
  }
  const setCode = extras[0]?.trim();
  const collectorNumber = extras[1]?.trim();
  return {
    qty,
    name,
    foil: false,
    board,
    ...(setCode ? { setCode: setCode.toUpperCase() } : {}),
    ...(collectorNumber ? { collectorNumber } : {}),
  };
}

function parseEntryText(input: string, initialBoard: Board): EntryParts | undefined {
  let line = input.trim();
  let board = initialBoard;
  if (/^SB\s*:/i.test(line)) {
    board = "sideboard";
    line = line.replace(/^SB\s*:\s*/i, "");
  }
  line = line.replace(/\s+#.*$/, "").trim();
  if (!line) return undefined;

  let foil = false;
  const foilMatch = line.match(/\s+(?:\*F\*|\[foil\]|\(foil\))\s*$/i);
  if (foilMatch) {
    foil = true;
    line = line.slice(0, foilMatch.index).trim();
  }

  let qty = 1;
  let body = line;
  const multiplier = line.match(/^(\d+)\s*x\s*(.+)$/i);
  const quantity = line.match(/^(\d+)\s+(.+)$/);
  const counted = multiplier ?? quantity;
  if (counted) {
    qty = Number(counted[1]);
    body = counted[2]?.trim() ?? "";
  } else if (/^\d+\s*$/.test(line)) {
    return undefined;
  }
  if (!body) return undefined;

  let setCode: string | undefined;
  let collectorNumber: string | undefined;
  const arenaSet = body.match(/^\[([A-Za-z0-9]{2,6})\]\s+(?:(\S+)\s+)?(.+)$/);
  if (arenaSet) {
    setCode = arenaSet[1]?.toUpperCase();
    if (arenaSet[2] && /^[A-Za-z0-9*]+$/.test(arenaSet[2])) collectorNumber = arenaSet[2];
    body = arenaSet[3]?.trim() ?? "";
  } else {
    const suffixSet = body.match(/^(.+?)\s+\(([A-Za-z0-9]{2,6})\)(?:\s+([A-Za-z0-9*]+))?$/);
    if (suffixSet) {
      body = suffixSet[1]?.trim() ?? "";
      setCode = suffixSet[2]?.toUpperCase();
      if (suffixSet[3]) collectorNumber = suffixSet[3];
    }
  }
  const name = body.replace(/^['"]|['"]$/g, "").trim();
  if (!name) return undefined;
  return {
    qty,
    name,
    foil,
    board,
    ...(setCode ? { setCode } : {}),
    ...(collectorNumber ? { collectorNumber } : {}),
  };
}

function entryKey(entry: EntryParts): string {
  return [
    normalizeCardName(entry.name),
    entry.setCode?.toUpperCase() ?? "",
    entry.collectorNumber?.toLowerCase() ?? "",
    entry.foil ? "foil" : "nonfoil",
    entry.board,
  ].join("\u001f");
}

export function parseDecklist(input: string, options: ParseOptions = {}): ParsedDecklist {
  const entriesByKey = new Map<string, ParsedDeckLine>();
  const diagnostics: ParseDiagnostic[] = [];
  let ignoredLineCount = 0;
  if (input.length > MAX_INPUT_CHARACTERS) {
    return {
      entries: [],
      diagnostics: [
        {
          code: "input-too-large",
          lineNumber: 1,
          rawLine: "",
          message: `A lista excede o limite de ${MAX_INPUT_CHARACTERS} caracteres.`,
        },
      ],
      ignoredLineCount: 0,
    };
  }

  const lines = input.split(/\r\n|\n|\r/);
  const maxLines = options.maxLines ?? DEFAULT_MAX_LINES;
  let board: Board = "main";
  let haveMainEntry = false;
  let previousWasBlank = false;
  let entriesSeen = 0;
  for (let index = 0; index < lines.length; index += 1) {
    const rawLine = lines[index] ?? "";
    const lineNumber = index + 1;
    const trimmed = rawLine.trim();
    if (!trimmed) {
      if (
        options.blankLineStartsSideboard !== false &&
        board === "main" &&
        haveMainEntry &&
        previousWasBlank === false
      ) {
        previousWasBlank = true;
      } else if (previousWasBlank && options.blankLineStartsSideboard !== false) {
        board = "sideboard";
      }
      ignoredLineCount += 1;
      continue;
    }
    if (previousWasBlank && board === "main" && options.blankLineStartsSideboard !== false) {
      board = "sideboard";
    }
    previousWasBlank = false;

    if (/^(?:#|\/\/)/.test(trimmed)) {
      ignoredLineCount += 1;
      continue;
    }
    if (/^about$/i.test(trimmed) || /^name(?:\s|$)/i.test(trimmed)) {
      ignoredLineCount += 1;
      continue;
    }
    const section = SECTION_HEADERS.get(trimmed.replace(/:$/, "").toLocaleLowerCase("en-US"));
    if (section) {
      board = section;
      ignoredLineCount += 1;
      continue;
    }
    if (entriesSeen >= maxLines) {
      diagnostics.push({
        code: "input-too-large",
        lineNumber,
        rawLine,
        message: `A lista excede o limite de ${maxLines} linhas de cartas.`,
      });
      break;
    }

    const csvFields = parseCsvFields(trimmed);
    const csvEntry = csvFields ? parseCsvEntry(csvFields, board) : undefined;
    const malformedQuotedCsv =
      trimmed.includes('"') && (trimmed.match(/"/g)?.length ?? 0) % 2 === 1;
    const parsed = malformedQuotedCsv ? undefined : (csvEntry ?? parseEntryText(trimmed, board));
    if (!parsed) {
      diagnostics.push({
        code: "invalid-line",
        lineNumber,
        rawLine,
        message: "Não foi possível interpretar esta linha como carta nem como metadado conhecido.",
      });
      continue;
    }
    if (!Number.isSafeInteger(parsed.qty) || parsed.qty < 1 || parsed.qty > 999) {
      diagnostics.push({
        code: "quantity-out-of-range",
        lineNumber,
        rawLine,
        message: "A quantidade deve ser um número inteiro entre 1 e 999.",
      });
      continue;
    }
    const normalizedName = normalizeCardName(parsed.name);
    if (!normalizedName) {
      diagnostics.push({
        code: "invalid-line",
        lineNumber,
        rawLine,
        message: "O nome da carta está vazio.",
      });
      continue;
    }
    entriesSeen += 1;
    if (parsed.board === "main") haveMainEntry = true;
    const key = entryKey(parsed);
    const prior = entriesByKey.get(key);
    if (prior) {
      const combinedQty = prior.qty + parsed.qty;
      if (combinedQty > 999_999) {
        diagnostics.push({
          code: "quantity-out-of-range",
          lineNumber,
          rawLine,
          message: "A soma de quantidades duplicadas excede o limite suportado.",
        });
        continue;
      }
      prior.qty = combinedQty;
      prior.lineNumbers.push(lineNumber);
      prior.rawLines.push(rawLine);
      continue;
    }
    const entry = ParsedDeckLineSchema.parse({
      id: `line-${lineNumber}`,
      qty: parsed.qty,
      name: parsed.name,
      normalizedName,
      ...(parsed.setCode ? { setCode: parsed.setCode } : {}),
      ...(parsed.collectorNumber ? { collectorNumber: parsed.collectorNumber } : {}),
      foil: parsed.foil,
      board: parsed.board,
      lineNumbers: [lineNumber],
      rawLines: [rawLine],
    });
    entriesByKey.set(key, entry);
  }
  return { entries: [...entriesByKey.values()], diagnostics, ignoredLineCount };
}

export { normalizeCardName };
