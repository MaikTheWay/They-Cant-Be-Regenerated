import {
  BookOpen,
  Check,
  CircleHelp,
  FileDown,
  FilePlus2,
  Layers3,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate, Route, Routes, useLocation } from "react-router";
import { legalNotice } from "../config/legal";
import ArtScreen from "../features/art/ArtScreen";
import ImportScreen from "../features/import/ImportScreen";
import { type StudioRoute, useStudioStore } from "./store";

const steps: { id: StudioRoute; path: string; icon: typeof FilePlus2; number: string }[] = [
  { id: "import", path: "/import", icon: FilePlus2, number: "01" },
  { id: "art", path: "/art", icon: Layers3, number: "02" },
  { id: "export", path: "/export", icon: FileDown, number: "03" },
];

function routeFromPath(path: string): StudioRoute {
  if (path === "/art") return "art";
  if (path === "/export") return "export";
  return "import";
}

function Stepper() {
  const location = useLocation();
  const current = routeFromPath(location.pathname);
  const { t } = useTranslation();
  const setRoute = useStudioStore((state) => state.setRoute);
  useEffect(() => setRoute(current), [current, setRoute]);
  const currentIndex = steps.findIndex((step) => step.id === current);
  return (
    <nav className="stepper" aria-label="Etapas do projeto">
      {steps.map((step, index) => {
        const Icon = step.icon;
        const active = step.id === current;
        const complete = index < currentIndex;
        return (
          <div
            className={`stepper-item ${active ? "is-active" : ""} ${complete ? "is-complete" : ""}`}
            key={step.id}
          >
            <Link to={step.path} aria-current={active ? "step" : undefined}>
              <span className="step-icon">
                {complete ? <Check size={15} /> : <Icon size={15} />}
              </span>
              <span className="step-number">{step.number}</span>
              <span className="step-label">{t(step.id)}</span>
            </Link>
            {index < steps.length - 1 && <span className="step-connector" aria-hidden="true" />}
          </div>
        );
      })}
    </nav>
  );
}

function Workspace({ route }: { route: StudioRoute }) {
  const copy = {
    import: {
      eyebrow: "SEU PRÓXIMO PLAYTEST COMEÇA AQUI",
      title: "Traga sua decklist.\nO resto ganha forma.",
      text: "Cole uma lista de cartas e prepare uma folha de playtest — sem enviar seu deck para um servidor.",
      button: "Colar decklist",
      icon: FilePlus2,
      pill: "IMPORTAÇÃO LOCAL",
    },
    art: {
      eyebrow: "ETAPA 02 · IDENTIDADE VISUAL",
      title: "Cada carta,\ndo seu jeito.",
      text: "Escolha a impressão e a arte que quer levar para a mesa. Suas seleções ficam neste dispositivo.",
      button: "Escolher impressões",
      icon: Layers3,
      pill: "CATÁLOGO DE CARTAS",
    },
    export: {
      eyebrow: "ETAPA 03 · PRONTO PARA A MESA",
      title: "Da tela ao papel.\nNo tamanho certo.",
      text: "Monte um PDF de playtest em A4 ou Letter, com medidas e margens prontas para conferir.",
      button: "Preparar PDF",
      icon: FileDown,
      pill: "IMPRESSÃO A4",
    },
  }[route];
  const Icon = copy.icon;
  return (
    <main id="main-content" className="workspace">
      <section className="hero-panel">
        <div className="hero-copy">
          <div className="eyebrow">
            <span className="eyebrow-line" />
            {copy.eyebrow}
          </div>
          <h1>
            {copy.title.split("\n").map((line, index) => (
              <span key={line}>
                {index > 0 && <br />}
                {line}
              </span>
            ))}
          </h1>
          <p className="hero-description">{copy.text}</p>
          <div className="hero-actions">
            <button
              className="primary-button"
              type="button"
              disabled
              aria-describedby="coming-soon"
            >
              <Icon size={17} />
              {copy.button}
              <span className="button-arrow">→</span>
            </button>
            <span id="coming-soon" className="coming-soon">
              Fluxo de{" "}
              {route === "import" ? "importação" : route === "art" ? "artes" : "exportação"} entra
              no próximo marco
            </span>
          </div>
        </div>
        <div className="tabletop-art" aria-hidden="true">
          <div className="halo halo-one" />
          <div className="halo halo-two" />
          <div className="card-silhouette card-back">
            <span className="card-glyph">✳</span>
          </div>
          <div className="card-silhouette card-front">
            <div className="card-top-line" />
            <div className="card-sun" />
            <div className="card-bottom-line" />
            <div className="card-caption" />
          </div>
          <span className="sparkle sparkle-one">✦</span>
          <span className="sparkle sparkle-two">✧</span>
          <div className="art-caption">
            <span className="art-caption-dot" />
            {copy.pill}
            <span className="art-caption-rule" />
          </div>
        </div>
      </section>
      <section className="utility-row" aria-label="Estado do projeto">
        <div className="utility-card">
          <span className="utility-icon">
            <ShieldCheck size={18} />
          </span>
          <span>
            <strong>Seu deck fica com você</strong>
            <small>Dados processados localmente</small>
          </span>
          <span className="status-dot" />
        </div>
        <div className="utility-card">
          <span className="utility-icon">
            <BookOpen size={18} />
          </span>
          <span>
            <strong>Um fluxo, três passos</strong>
            <small>Lista · impressões · impressão</small>
          </span>
          <span className="utility-trail">01 / 03</span>
        </div>
        <div className="utility-card help-card">
          <span className="utility-icon">
            <CircleHelp size={18} />
          </span>
          <span>
            <strong>Feito para playtest</strong>
            <small>Privado. Pessoal. Sem venda.</small>
          </span>
          <Sparkles size={16} className="utility-spark" />
        </div>
      </section>
    </main>
  );
}

export default function App() {
  const { t } = useTranslation();
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Pular para o conteúdo
      </a>
      <header className="topbar">
        <Link className="brand" to="/" aria-label="They-Cant-Be-Regenerated, início">
          <span className="brand-mark">
            <span />
          </span>
          <span className="brand-name">
            They-Cant-Be-Regenerated
            <small>PLAYTEST WORKSHOP</small>
          </span>
        </Link>
        <Stepper />
        <div className="topbar-right">
          <span className="local-badge">
            <span />
            LOCAL FIRST
          </span>
          <span className="avatar-mark" role="img" aria-label="Área pessoal">
            M
          </span>
        </div>
      </header>
      <Routes>
        <Route path="/" element={<Navigate to="/import" replace />} />
        <Route path="/import" element={<ImportScreen />} />
        <Route path="/art" element={<ArtScreen />} />
        <Route path="/export" element={<Workspace route="export" />} />
        <Route path="*" element={<Navigate to="/import" replace />} />
      </Routes>
      <footer className="legal-footer">
        <span>{legalNotice.nonAffiliation}</span>
        <span className="legal-separator">·</span>
        <span>{legalNotice.ownership}</span>
        <a href={legalNotice.fanContentPolicyUrl} target="_blank" rel="noreferrer">
          Política de Fan Content ↗
        </a>
        <span className="footer-lang">{t("import") === "Importar" ? "PT" : "EN"}</span>
      </footer>
    </div>
  );
}
