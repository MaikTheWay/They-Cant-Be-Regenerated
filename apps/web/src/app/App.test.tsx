import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import App from "./App";
import "./i18n";

afterEach(() => cleanup());

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe("application shell", () => {
  it("shows three primary workflow steps and the legal notice", () => {
    renderAt("/import");
    expect(screen.getByRole("navigation", { name: "Etapas do projeto" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Importar/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Escolher artes/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Exportar PDF/ })).toBeInTheDocument();
    expect(screen.getByText(/não é afiliado/i)).toBeInTheDocument();
  });

  it("renders editable import controls and does not enable continue for an empty list", () => {
    renderAt("/import");
    expect(screen.getByRole("heading", { name: "Sua lista" })).toBeInTheDocument();
    expect(screen.getByLabelText("Cole ou digite uma decklist")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Continuar para artes/ })).toBeDisabled();
    expect(screen.getByText("Cartas reconhecidas")).toBeInTheDocument();
  });

  it("parses the pasted text locally and shows a review row", async () => {
    renderAt("/import");
    fireEvent.change(screen.getByLabelText("Cole ou digite uma decklist"), {
      target: { value: "3 Test Card" },
    });
    await waitFor(
      () =>
        expect(screen.getByRole("textbox", { name: "Nome da carta, linha 1" })).toHaveValue(
          "Test Card",
        ),
      { timeout: 1000 },
    );
    expect(screen.getByText("3× · sem correspondência")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Continuar para artes/ })).toBeDisabled();
  });

  it("keeps the art and export routes and step navigation working", () => {
    renderAt("/art");
    expect(screen.getByRole("heading", { name: /Cada carta/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Exportar PDF/ })).toBeInTheDocument();
  });
});
