import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import App from "./App";
import "./i18n";

describe("application shell", () => {
  it("shows three primary workflow steps and the legal notice", () => {
    render(
      <MemoryRouter initialEntries={["/import"]}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.getByRole("navigation", { name: "Etapas do projeto" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Importar/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Escolher artes/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Exportar PDF/ })).toBeInTheDocument();
    expect(screen.getByText(/não é afiliado/i)).toBeInTheDocument();
  });

  it("renders the import route and keeps unfinished functionality disabled", () => {
    render(
      <MemoryRouter initialEntries={["/import"]}>
        <App />
      </MemoryRouter>,
    );
    expect(
      screen
        .getAllByRole("heading")
        .some((heading) => heading.textContent?.includes("Traga sua decklist")),
    ).toBe(true);
    expect(
      screen
        .getAllByRole("button")
        .some(
          (button) =>
            button.textContent?.includes("Colar decklist") && button.hasAttribute("disabled"),
        ),
    ).toBe(true);
  });
});
