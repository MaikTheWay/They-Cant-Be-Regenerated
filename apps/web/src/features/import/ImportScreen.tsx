import { type ParseDiagnostic, parseDecklist } from "@they-cant-be-regenerated/deck-parser";
import { Check, Clipboard, FileUp, LoaderCircle, RotateCcw, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import {
  type ImportRequest,
  type ImportResponse,
  type ImportRow,
  importWorkerUrl,
} from "./protocol";

const STORAGE_KEY = "tcbr.import.v1";
interface SavedState {
  original: string;
  source: string;
  ignoredIds: string[];
  overrides: Record<string, string>;
}
function readSaved(): SavedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { original: "", source: "", ignoredIds: [], overrides: {} };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) throw new Error("Formato local inválido");
    const value = parsed as Partial<SavedState>;
    return {
      original: typeof value.original === "string" ? value.original : "",
      source: typeof value.source === "string" ? value.source : "",
      ignoredIds: Array.isArray(value.ignoredIds)
        ? value.ignoredIds.filter((v): v is string => typeof v === "string")
        : [],
      overrides: value.overrides && typeof value.overrides === "object" ? value.overrides : {},
    };
  } catch {
    return { original: "", source: "", ignoredIds: [], overrides: {} };
  }
}

export default function ImportScreen() {
  const navigate = useNavigate();
  const [saved] = useState(readSaved);
  const [text, setText] = useState(saved.original);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [diagnostics, setDiagnostics] = useState<ParseDiagnostic[]>([]);
  const [loading, setLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [storageError, setStorageError] = useState("");
  const [ignored, setIgnored] = useState<Set<string>>(() => new Set(saved.ignoredIds));
  const [overrides, setOverrides] = useState<Record<string, string>>(saved.overrides);
  const [dragging, setDragging] = useState(false);
  const worker = useRef<Worker | null>(null);
  const requestId = useRef(0);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    try {
      const w = new Worker(importWorkerUrl, { type: "module" });
      worker.current = w;
      w.onmessage = (event: MessageEvent<ImportResponse>) => {
        const data = event.data;
        if (data.type === "catalog-ready") {
          if (alive) {
            setLoading(false);
            setCatalogError("");
          }
          return;
        }
        if (data.type === "catalog-error") {
          if (alive) {
            setLoading(false);
            setCatalogError(data.message);
          }
          return;
        }
        if (data.requestId !== requestId.current) return;
        if (data.type === "parsed") {
          setRows(data.rows);
          setDiagnostics(data.diagnostics);
        }
        if (data.type === "parse-error") {
          setCatalogError(data.message);
        }
        if (data.type === "match-result")
          setRows((previous) =>
            previous.map((row) =>
              row.id === data.rowId ? { ...row, matched: data.matched } : row,
            ),
          );
      };
      w.onerror = () => {
        if (alive) {
          setLoading(false);
          setCatalogError("Não foi possível iniciar o catálogo local.");
        }
      };
      w.postMessage({ type: "load-catalog" } satisfies ImportRequest);
    } catch {
      setLoading(false);
      setCatalogError("Este navegador não conseguiu iniciar o processamento local.");
    }
    return () => {
      alive = false;
      worker.current?.terminate();
      worker.current = null;
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!text.trim()) {
        setRows([]);
        setDiagnostics([]);
        return;
      }
      if (!worker.current || loading || catalogError) {
        const parsed = parseDecklist(text);
        const newRows: ImportRow[] = parsed.entries.map((entry) => ({
          id: entry.id,
          raw: entry.rawLines.join("\n"),
          quantity: entry.qty,
          name: entry.name,
          matched: false,
          lineNumbers: entry.lineNumbers,
        }));
        setRows(newRows);
        setDiagnostics(parsed.diagnostics);
        return;
      }
      const id = ++requestId.current;
      worker.current.postMessage({ type: "parse", requestId: id, text } satisfies ImportRequest);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [text, loading, catalogError]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          original: text,
          source: saved.source,
          ignoredIds: [...ignored],
          overrides,
        } satisfies SavedState),
      );
      setStorageError("");
    } catch {
      setStorageError(
        "Não foi possível salvar neste dispositivo. Verifique o espaço disponível e as permissões do navegador.",
      );
    }
  }, [text, ignored, overrides, saved.source]);

  const doParse = useCallback(
    (value: string) => {
      setText(value);
      if (worker.current && !loading && !catalogError) {
        const id = ++requestId.current;
        worker.current.postMessage({
          type: "parse",
          requestId: id,
          text: value,
        } satisfies ImportRequest);
      }
    },
    [loading, catalogError],
  );
  const unresolved = rows.filter((row) => !row.matched && !ignored.has(row.id));
  const matchedCount = rows.filter((row) => row.matched).length;
  const loadFile = async (file?: File) => {
    if (!file) return;
    if (
      !/\.(txt|csv)$/i.test(file.name) &&
      !["text/plain", "text/csv", "application/csv"].includes(file.type)
    ) {
      setCatalogError("Formato não suportado. Escolha um arquivo .txt ou .csv.");
      return;
    }
    try {
      doParse(await file.text());
      setCatalogError("");
    } catch {
      setCatalogError("Não foi possível ler o arquivo selecionado.");
    }
  };
  const pasteClipboard = async () => {
    try {
      const value = await navigator.clipboard.readText();
      if (value) doParse(value);
    } catch {
      setCatalogError(
        "A área de transferência não está disponível. Cole o texto diretamente na lista.",
      );
    }
  };
  const updateRow = (id: string, value: string) => {
    setOverrides((previous) => ({ ...previous, [id]: value }));
    setRows((previous) =>
      previous.map((row) => (row.id === id ? { ...row, name: value, matched: false } : row)),
    );
    if (worker.current && !loading && !catalogError)
      worker.current.postMessage({
        type: "match-name",
        requestId: ++requestId.current,
        rowId: id,
        name: value,
      } satisfies ImportRequest);
  };
  const unresolvedCount = unresolved.length;
  const countCards = useMemo(
    () => rows.reduce((sum, row) => sum + Math.max(1, row.quantity), 0),
    [rows],
  );

  return (
    <main id="main-content" className="import-workspace">
      <div className="import-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" />
            ETAPA 01 · IMPORTAÇÃO LOCAL
          </div>
          <h1>
            Traga sua decklist.
            <br />O resto ganha forma.
          </h1>
          <p>
            Seu texto original fica preservado. A lista é analisada neste dispositivo, sem enviar
            nomes de cartas pela rede.
          </p>
        </div>
        <div className="import-local-mark">
          <span>◉</span> SOMENTE NESTE DISPOSITIVO
        </div>
      </div>
      <div className="import-grid">
        <section className="import-panel" aria-labelledby="deck-input-heading">
          <div className="panel-heading">
            <div>
              <span className="panel-kicker">FONTE</span>
              <h2 id="deck-input-heading">Sua lista</h2>
            </div>
            <button className="subtle-button" type="button" onClick={pasteClipboard}>
              <Clipboard size={15} /> Colar da área de transferência
            </button>
          </div>
          <label className="sr-only" htmlFor="decklist-input">
            Cole ou digite uma decklist
          </label>
          <textarea
            id="decklist-input"
            value={text}
            onChange={(event) => doParse(event.target.value)}
            placeholder={"Ex.:\n4 Lightning Bolt\n1 Island"}
            spellCheck={false}
          />
          <div className="input-meta">
            <span>Texto original preservado para edição</span>
            <span>{text.length.toLocaleString()} caracteres</span>
          </div>
          <label
            className={`drop-zone ${dragging ? "is-dragging" : ""}`}
            aria-label="Arraste uma decklist ou escolha um arquivo de texto ou CSV"
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              void loadFile(event.dataTransfer.files[0]);
            }}
          >
            <FileUp size={18} />
            <span>Solte um arquivo .txt ou .csv aqui</span>
            <span className="text-button">ou escolha arquivo</span>
            <input
              ref={fileRef}
              hidden
              type="file"
              accept=".txt,.csv,text/plain,text/csv"
              onChange={(event) => {
                void loadFile(event.target.files?.[0]);
                event.currentTarget.value = "";
              }}
            />
          </label>
          {storageError && (
            <p className="inline-error" role="alert">
              {storageError}
            </p>
          )}
          {catalogError && (
            <p className="inline-error" role="alert">
              {catalogError}
            </p>
          )}
          {diagnostics.length > 0 && (
            <div className="parse-notice" role="status">
              {diagnostics.length} linha(s) precisam de revisão. Elas continuam no texto original.
            </div>
          )}
        </section>
        <section className="import-panel review-panel" aria-labelledby="review-heading">
          <div className="panel-heading">
            <div>
              <span className="panel-kicker">REVISÃO</span>
              <h2 id="review-heading">Cartas reconhecidas</h2>
            </div>
            <span className="count-badge">{rows.length} linhas</span>
          </div>
          <div className="catalog-status" role="status">
            {loading ? (
              <>
                <LoaderCircle className="spin" size={15} /> Carregando catálogo local…
              </>
            ) : catalogError ? (
              <>
                <X size={15} /> Catálogo indisponível
              </>
            ) : (
              <>
                <Check size={15} /> Catálogo local pronto
              </>
            )}
          </div>
          {rows.length === 0 ? (
            <div className="empty-review">
              <span className="empty-glyph">✳</span>
              <strong>Sua lista aparece aqui</strong>
              <small>Adicione uma decklist acima para revisar correspondências.</small>
            </div>
          ) : (
            <div className="row-list">
              {rows.map((row) => (
                <div
                  className={`deck-row ${row.matched ? "is-matched" : "is-unresolved"} ${ignored.has(row.id) ? "is-ignored" : ""}`}
                  key={row.id}
                >
                  <span
                    className="row-status"
                    role="img"
                    aria-label={
                      row.matched
                        ? "Reconhecida"
                        : ignored.has(row.id)
                          ? "Ignorada"
                          : "Sem correspondência"
                    }
                  >
                    {row.matched ? (
                      <Check size={15} />
                    ) : ignored.has(row.id) ? (
                      <X size={15} />
                    ) : (
                      "!"
                    )}
                  </span>
                  <div className="row-content">
                    <input
                      aria-label={`Nome da carta, linha ${row.lineNumbers[0]}`}
                      value={overrides[row.id] ?? row.name}
                      onChange={(event) => updateRow(row.id, event.target.value)}
                    />
                    <small>
                      {row.quantity}× ·{" "}
                      {row.matched
                        ? "reconhecida no catálogo"
                        : ignored.has(row.id)
                          ? "ignorada"
                          : "sem correspondência"}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={ignored.has(row.id) ? "Revisar linha" : "Ignorar linha"}
                    onClick={() =>
                      setIgnored((previous) => {
                        const next = new Set(previous);
                        if (next.has(row.id)) next.delete(row.id);
                        else next.add(row.id);
                        return next;
                      })
                    }
                  >
                    {ignored.has(row.id) ? <RotateCcw size={15} /> : <X size={15} />}
                  </button>
                  <button
                    type="button"
                    className="icon-button danger"
                    aria-label="Remover linha"
                    onClick={() =>
                      setRows((previous) => previous.filter((item) => item.id !== row.id))
                    }
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="import-summary">
            <span>
              <strong>{countCards}</strong> cartas
            </span>
            <span>
              <strong>{matchedCount}</strong> reconhecidas
            </span>
            <span>
              <strong>{unresolvedCount}</strong> pendentes
            </span>
          </div>
          <div className="continue-row">
            <button
              className="primary-button"
              type="button"
              disabled={loading || unresolvedCount > 0 || rows.length === 0}
              onClick={() => navigate("/art")}
            >
              Continuar para artes <span className="button-arrow">→</span>
            </button>
            <small>
              {unresolvedCount > 0
                ? "Resolva ou ignore as linhas sem correspondência para continuar."
                : rows.length
                  ? "Lista pronta para a próxima etapa."
                  : "Adicione cartas para começar."}
            </small>
          </div>
        </section>
      </div>
    </main>
  );
}
