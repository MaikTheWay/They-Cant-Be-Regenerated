import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router";
import App from "./app/App";
import "./app/i18n";
import "./styles/theme.css";
import "./styles/app.css";
import { logEvent } from "./lib/logger";

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("E_APP_ROOT: elemento raiz da aplicação não encontrado.");

window.addEventListener("error", (event) =>
  logEvent({ level: "error", scope: "window", msg: event.message }),
);
window.addEventListener("unhandledrejection", (event) =>
  logEvent({
    level: "error",
    scope: "promise",
    msg: "Rejeição não tratada",
    data: { reason: String(event.reason) },
  }),
);

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js").catch((error: unknown) => {
      logEvent({
        level: "warn",
        scope: "pwa",
        msg: "Registro do Service Worker falhou",
        data: { error: String(error) },
      });
    });
  });
}
