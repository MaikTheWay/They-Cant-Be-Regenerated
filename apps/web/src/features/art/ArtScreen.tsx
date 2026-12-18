import type { CatalogPrinting } from "@they-cant-be-regenerated/domain";
import { ArrowDown, ArrowUp, RotateCcw, Upload, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ART_KEY,
  type ArtChoice,
  type ArtState,
  type DeckCard,
  getImage,
  readArt,
  readImport,
  sanitizeImage,
  storeImage,
} from "./protocol";

const initialFilters = {
  lang: "",
  set: "",
  frame: "",
  border: "",
  fullArt: false,
  promo: false,
  foil: "",
  year: "",
};
type Filters = typeof initialFilters;
type UndoEntry = { identity: string; previous: ArtChoice | undefined };
const THUMB = 128;
export default function ArtScreen() {
  const [deck, setDeck] = useState<DeckCard[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [selected, setSelected] = useState(0),
    [filters, setFilters] = useState<Filters>(initialFilters),
    [search, setSearch] = useState(""),
    [state, setState] = useState<ArtState>(readArt),
    [undo, setUndo] = useState<UndoEntry[]>([]),
    [face, setFace] = useState(0),
    [customUrl, setCustomUrl] = useState(""),
    [notice, setNotice] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const helpButtonRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const dialogOpenRef = useRef(false);
  const shortcutsRef = useRef({
    changeCard: (_delta: number) => {},
    choose: (_printing: CatalogPrinting) => {},
    printings: [] as CatalogPrinting[],
    selectedPrintingId: "",
    clear: () => {},
    openHelp: () => {},
  });
  const [helpOpen, setHelpOpen] = useState(false);
  const [tokens, setTokens] = useState<CatalogPrinting[]>([]);
  const [progress, setProgress] = useState(0);
  const objectUrlRef = useRef("");
  useEffect(() => {
    if (typeof Worker === "undefined") {
      setError("Web Worker indisponível neste ambiente.");
      setLoading(false);
      return;
    }
    const worker = new Worker(new URL("./art.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<import("./protocol").ArtWorkerResponse>) => {
      const message = event.data;
      if (message.type === "progress") setProgress(message.loaded);
      else if (message.type === "ready") {
        setDeck(message.deck);
        setTokens(message.tokens);
        setLoading(false);
      } else {
        setError(message.message);
        setLoading(false);
      }
    };
    worker.postMessage({ type: "load", imported: readImport() });
    return () => {
      worker.postMessage({ type: "cancel" });
      worker.terminate();
    };
  }, []);
  useEffect(
    () => () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    },
    [],
  );
  useEffect(() => {
    const ownedUrl = customUrl;
    return () => {
      if (ownedUrl && objectUrlRef.current === ownedUrl) {
        URL.revokeObjectURL(ownedUrl);
        objectUrlRef.current = "";
      }
    };
  }, [customUrl]);
  useEffect(() => {
    try {
      localStorage.setItem(ART_KEY, JSON.stringify(state));
      setNotice("");
    } catch {
      setNotice(
        "Não foi possível salvar as escolhas (quota/armazenamento indisponível). Libere espaço e tente novamente.",
      );
    }
  }, [state]);
  const card = deck[selected];
  const current =
    card?.printings.find((p) => p.id === state.choices[card.identity]?.printingId) ??
    card?.printings[0];
  const printings = useMemo(() => {
    if (!card) return [];
    return card.printings.filter((p) => {
      const f = filters;
      return (
        (!f.lang || p.lang === f.lang) &&
        (!f.set || p.set === f.set) &&
        (!f.frame || p.frame === f.frame) &&
        (!f.border || p.borderColor === f.border) &&
        (!f.fullArt || p.fullArt) &&
        (!f.promo || p.promo) &&
        (!f.foil || p.finishes.includes(f.foil)) &&
        (!f.year || (p.releasedAt ?? "").startsWith(f.year)) &&
        (!search ||
          `${p.name} ${p.setName} ${p.set} ${p.collectorNumber}`
            .toLowerCase()
            .includes(search.toLowerCase()))
      );
    });
  }, [card, filters, search]);
  const choose = (printing: CatalogPrinting) => {
    if (!card) return;
    const old = state.choices[card.identity];
    setUndo((prev) => [...prev.slice(-99), { identity: card.identity, previous: old }]);
    setState((prev) => ({
      choices: {
        ...prev.choices,
        [card.identity]: { printingId: printing.id, finish: card.foil ? "foil" : "nonfoil" },
      },
    }));
  };
  const changeCard = (delta: number) => {
    setSelected((n) => Math.max(0, Math.min(deck.length - 1, n + delta)));
    setFace(0);
  };
  shortcutsRef.current = {
    changeCard,
    choose,
    printings,
    selectedPrintingId: current?.id ?? "",
    clear: () => {
      setSearch("");
      setFilters(initialFilters);
    },
    openHelp: () => {
      setHelpOpen(true);
    },
  };
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (helpOpen && !dialog.open) {
      dialog.showModal();
      dialog.querySelector<HTMLButtonElement>("[data-dialog-close]")?.focus();
    } else if (!helpOpen && dialog.open) {
      dialog.close();
      helpButtonRef.current?.focus();
    }
    dialogOpenRef.current = helpOpen;
  }, [helpOpen]);
  const undoChoice = () => {
    if (!undo.length) return;
    const entry = undo[undo.length - 1];
    if (!entry) return;
    setUndo((v) => v.slice(0, -1));
    setState((v) => {
      const choices = { ...v.choices };
      if (entry.previous) choices[entry.identity] = entry.previous;
      else delete choices[entry.identity];
      return { choices };
    });
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target;
      if (e.key === "Escape" && dialogOpenRef.current) {
        e.preventDefault();
        const dialog = dialogRef.current;
        if (dialog?.open) dialog.close();
        // Keep the reflected open state deterministic in DOM test environments
        // whose close() method is present but does not update the element.
        dialog?.removeAttribute("open");
        dialogOpenRef.current = false;
        setHelpOpen(false);
        helpButtonRef.current?.focus();
        return;
      }
      if (!(target instanceof HTMLElement)) return;
      if (
        target.matches(
          "input, textarea, select, button, [contenteditable='true'], [role='textbox']",
        ) ||
        target.isContentEditable
      )
        return;
      const actions = shortcutsRef.current;
      if (e.key === "?") {
        e.preventDefault();
        actions.openHelp();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        actions.changeCard(1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        actions.changeCard(-1);
      } else if (e.key === "Enter") {
        const printing =
          actions.printings.find((p) => p.id === actions.selectedPrintingId) ??
          actions.printings[0];
        if (printing) {
          e.preventDefault();
          actions.choose(printing);
        }
      } else if (e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "Escape") {
        actions.clear();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const upload = async (file?: File) => {
    if (!file || !card) return;
    try {
      const { blob, width, height } = await sanitizeImage(file);
      const id = `upload-${card.identity}`;
      await storeImage(id, blob);
      const ratio = width / height;
      const warnings: string[] = [];
      if (width < 600 || height < 600) warnings.push("resolução abaixo de 600 px");
      if (Math.abs(ratio - 63 / 88) / (63 / 88) > 0.02)
        warnings.push("proporção fora de 63:88 (tolerância 2%)");
      if (deck[selected]?.identity === card.identity) {
        const url = URL.createObjectURL(blob);
        if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = url;
        setCustomUrl(url);
        setNotice(
          warnings.length
            ? `Imagem salva localmente. Aviso: ${warnings.join("; ")}.`
            : "Imagem recodificada em PNG e salva localmente.",
        );
      }
      setState((v) => ({
        choices: {
          ...v.choices,
          [card.identity]: {
            ...(v.choices[card.identity] ?? { printingId: current?.id ?? "" }),
            imageId: id,
          },
        },
      }));
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Falha ao importar imagem.");
    }
  };
  useEffect(() => {
    let alive = true;
    const id = card && state.choices[card.identity]?.imageId;
    if (id) {
      getImage(id)
        .then((blob) => {
          if (alive && blob) {
            const url = URL.createObjectURL(blob);
            if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
            objectUrlRef.current = url;
            setCustomUrl(url);
          }
        })
        .catch(() => setNotice("Não foi possível ler a imagem salva."));
    } else setCustomUrl("");
    return () => {
      alive = false;
    };
  }, [card, state.choices]);
  const image =
    customUrl || current?.faces[face]?.images.large || current?.faces[face]?.images.normal;
  const relatedTokens = useMemo(() => {
    const ids = new Set(current?.relatedTokens.map((token) => token.id) ?? []);
    return tokens.filter((token) => ids.has(token.id));
  }, [current, tokens]);
  const setFilter = (key: keyof Filters, value: string | boolean) =>
    setFilters((v) => ({ ...v, [key]: value }));
  const options = (key: "lang" | "set" | "frame" | "border") =>
    [
      ...new Set((card?.printings ?? []).map((p) => (key === "border" ? p.borderColor : p[key]))),
    ].sort();
  return (
    <main id="main-content" className="art-workspace">
      <div className="art-heading">
        <div>
          <span className="panel-kicker">ETAPA 02 · ARTES E IMPRESSÕES</span>
          <h1>Cada carta, do seu jeito.</h1>
          <p>
            Escolha entre impressões do catálogo disponível no dispositivo. Suas escolhas são salvas
            localmente.
          </p>
        </div>
        <span className="count-badge">
          {deck.length} cartas · {Object.keys(state.choices).length} escolhidas
        </span>
      </div>
      {loading ? (
        <p role="status">
          Carregando catálogo local…{" "}
          {progress ? `${progress.toLocaleString()} impressões lidas` : ""}
        </p>
      ) : error ? (
        <p className="inline-error" role="alert">
          {error}
        </p>
      ) : deck.length === 0 ? (
        <section className="art-empty">
          <h2>Nenhuma carta pronta para escolher</h2>
          <p>
            Importe uma decklist reconhecida em M2. Linhas ignoradas ou sem correspondência não
            aparecem aqui.
          </p>
          <a href="/import">Voltar à importação</a>
        </section>
      ) : (
        <div className="art-layout">
          <aside className="art-card-list" aria-label="Cartas do deck">
            {deck.map((d, i) => (
              <button
                key={d.identity}
                type="button"
                className={`art-card-row ${selected === i ? "active" : ""}`}
                onClick={() => {
                  setSelected(i);
                  setFace(0);
                }}
              >
                <span>{d.quantity}×</span>
                <span>
                  {d.name}
                  <small>{d.board}</small>
                </span>
                <span>{state.choices[d.identity] ? "✓" : ""}</span>
              </button>
            ))}
          </aside>
          <section className="art-editor" aria-label="Editor de impressão">
            <div className="art-toolbar">
              <strong>{card?.name}</strong>
              <span>
                {selected + 1} / {deck.length}
              </span>
              <button
                type="button"
                className="icon-button"
                onClick={undoChoice}
                disabled={!undo.length}
                aria-label="Desfazer escolha"
              >
                <RotateCcw size={16} />
              </button>
              <button
                type="button"
                className="icon-button"
                onClick={() => changeCard(-1)}
                aria-label="Carta anterior"
              >
                <ArrowUp size={16} />
              </button>
              <button
                type="button"
                className="icon-button"
                onClick={() => changeCard(1)}
                aria-label="Próxima carta"
              >
                <ArrowDown size={16} />
              </button>
              <button
                id="art-help"
                ref={helpButtonRef}
                type="button"
                className="icon-button"
                title="Atalhos: setas, Enter, Esc, ?"
                aria-label="Ajuda de atalhos"
                aria-haspopup="dialog"
                onClick={() => setHelpOpen(true)}
              >
                ?
              </button>
            </div>
            <div className="art-inspector">
              <div className="art-preview">
                <div className="flip-card">
                  <img
                    className="preview-image"
                    src={image}
                    alt={current?.faces[face]?.name ?? card?.name}
                  />
                </div>
                <div className="preview-actions">
                  <button
                    type="button"
                    onClick={() =>
                      setFace((f) => (current?.faces.length ? (f + 1) % current.faces.length : 0))
                    }
                    disabled={!current || current.faces.length < 2}
                  >
                    Virar carta
                  </button>
                  <button type="button" onClick={() => fileRef.current?.click()}>
                    <Upload size={14} /> Enviar imagem local
                  </button>
                  <input
                    ref={fileRef}
                    className="sr-only"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void upload(e.currentTarget.files?.[0])}
                  />
                  {customUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!card) return;
                        setCustomUrl("");
                        setState((v) => ({
                          choices: {
                            ...v.choices,
                            [card.identity]: { printingId: current?.id ?? "" },
                          },
                        }));
                      }}
                    >
                      Remover imagem local <X size={13} />
                    </button>
                  )}
                </div>
                <span className="preview-size">Prévia ampliada · Normal</span>
              </div>
              <div className="art-options">
                <div className="filter-grid">
                  <label>
                    Idioma
                    <select
                      value={filters.lang}
                      onChange={(e) => setFilter("lang", e.target.value)}
                    >
                      <option value="">Todos</option>
                      {options("lang").map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Set
                    <select value={filters.set} onChange={(e) => setFilter("set", e.target.value)}>
                      <option value="">Todos</option>
                      {options("set").map((v) => (
                        <option key={v} value={v}>
                          {v.toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Frame
                    <select
                      value={filters.frame}
                      onChange={(e) => setFilter("frame", e.target.value)}
                    >
                      <option value="">Todos</option>
                      {options("frame").map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Border
                    <select
                      value={filters.border}
                      onChange={(e) => setFilter("border", e.target.value)}
                    >
                      <option value="">Todas</option>
                      {options("border").map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Acabamento
                    <select
                      value={filters.foil}
                      onChange={(e) => setFilter("foil", e.target.value)}
                    >
                      <option value="">Todos</option>
                      <option value="foil">Foil</option>
                      <option value="nonfoil">Nonfoil</option>
                    </select>
                  </label>
                  <label>
                    Ano
                    <input
                      inputMode="numeric"
                      maxLength={4}
                      placeholder="ex. 2024"
                      value={filters.year}
                      onChange={(e) => setFilter("year", e.target.value)}
                    />
                  </label>
                  <label className="check-filter">
                    <input
                      type="checkbox"
                      checked={filters.fullArt}
                      onChange={(e) => setFilter("fullArt", e.target.checked)}
                    />{" "}
                    Full art
                  </label>
                  <label className="check-filter">
                    <input
                      type="checkbox"
                      checked={filters.promo}
                      onChange={(e) => setFilter("promo", e.target.checked)}
                    />{" "}
                    Promo
                  </label>
                </div>
                <label className="art-search">
                  Filtrar impressões
                  <input
                    ref={searchRef}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Nome, set ou número"
                  />
                </label>
                <p className="printing-count">
                  {printings.length} impressões disponíveis
                  {card?.foil ? " · decklist indica foil" : ""}
                </p>
                <div className="printing-grid">
                  <div
                    style={{
                      height: Math.ceil(printings.length / 4) * THUMB,
                      position: "relative",
                    }}
                  >
                    <VirtualCards
                      items={printings}
                      {...(current ? { selectedId: current.id } : {})}
                      onChoose={choose}
                    />
                  </div>
                </div>
              </div>
            </div>
            {relatedTokens.length > 0 && (
              <section className="related-tokens">
                <h3>Tokens relacionados</h3>
                {relatedTokens.map((token) => {
                  const key = `token:${token.id}`;
                  const choice = state.choices[key]?.printingId;
                  return (
                    <label key={token.id}>
                      {token.name} —{" "}
                      <select
                        aria-label={`Impressão do token ${token.name}`}
                        value={choice ?? token.id}
                        onChange={(e) =>
                          setState((prev) => ({
                            choices: { ...prev.choices, [key]: { printingId: e.target.value } },
                          }))
                        }
                      >
                        <option value={token.id}>
                          {token.set.toUpperCase()} · {token.collectorNumber} · {token.lang}
                        </option>
                        {tokens
                          .filter((p) => p.name === token.name)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.set.toUpperCase()} · {p.collectorNumber} · {p.lang}
                            </option>
                          ))}
                      </select>
                    </label>
                  );
                })}
              </section>
            )}
            {notice && (
              <p className="art-notice" role="status">
                {notice}
              </p>
            )}
          </section>
        </div>
      )}
      <p className="art-shortcuts">
        Atalhos: ←/→ carta anterior/próxima · Enter impressão selecionada/mais recente · / busca ·
        Esc limpa filtros · ? ajuda
      </p>
      <dialog
        ref={dialogRef}
        className="art-help-dialog"
        aria-labelledby="art-help-title"
        aria-describedby="art-help-description"
        onCancel={(event) => {
          event.preventDefault();
          setHelpOpen(false);
        }}
        onClose={() => {
          dialogOpenRef.current = false;
          if (helpOpen) setHelpOpen(false);
        }}
      >
        <div className="art-help-heading">
          <h2 id="art-help-title">Atalhos de teclado</h2>
          <button
            type="button"
            className="icon-button"
            data-dialog-close
            aria-label="Fechar ajuda"
            onClick={() => setHelpOpen(false)}
          >
            <X size={16} />
          </button>
        </div>
        <p id="art-help-description">
          Use estes atalhos para navegar e escolher impressões. Eles ficam inativos enquanto um
          controle estiver em foco.
        </p>
        <ul>
          <li>
            <kbd>←</kbd> / <kbd>→</kbd> Carta anterior / próxima
          </li>
          <li>
            <kbd>Enter</kbd> Selecionar a impressão focada ou a mais recente
          </li>
          <li>
            <kbd>/</kbd> Focar busca de impressões
          </li>
          <li>
            <kbd>Esc</kbd> Fechar esta ajuda; sem modal, limpar busca e filtros
          </li>
          <li>
            <kbd>?</kbd> Abrir esta ajuda
          </li>
        </ul>
      </dialog>
    </main>
  );
}
function VirtualCards({
  items,
  selectedId,
  onChoose,
}: {
  items: CatalogPrinting[];
  selectedId?: string | undefined;
  onChoose: (p: CatalogPrinting) => void;
}) {
  const [scrollTop, setScrollTop] = useState(0);
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = document.querySelector(".printing-grid");
    if (!el) return;
    const listener = () => setScrollTop(el.scrollTop);
    el.addEventListener("scroll", listener);
    return () => el.removeEventListener("scroll", listener);
  }, []);
  const start = Math.max(0, Math.floor(scrollTop / THUMB) * 4 - 4);
  return (
    <div
      style={{
        position: "absolute",
        top: Math.floor(start / 4) * THUMB,
        left: 0,
        right: 0,
        display: "grid",
        gridTemplateColumns: "repeat(4,minmax(0,1fr))",
        gap: 8,
      }}
      ref={ref}
    >
      {items.slice(start, start + 48).map((p) => (
        <button
          type="button"
          key={p.id}
          className={`printing-tile ${p.id === selectedId ? "selected" : ""}`}
          style={{ height: THUMB }}
          onClick={() => onChoose(p)}
          aria-label={`Selecionar ${p.setName}, ${p.lang}, ${p.collectorNumber}`}
        >
          {p.faces[0]?.images.small ? (
            <img src={p.faces[0].images.small} alt="" loading="lazy" />
          ) : (
            <span className="printing-placeholder">{p.name}</span>
          )}
          <span>
            {p.set.toUpperCase()} · {p.collectorNumber} · {p.lang}
          </span>
        </button>
      ))}
    </div>
  );
}
