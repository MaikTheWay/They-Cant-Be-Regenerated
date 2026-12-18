import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ArtScreen from "./ArtScreen";
import type { ArtWorkerResponse } from "./protocol";

const printings = [
  {
    id: "new",
    name: "Card",
    set: "new",
    setName: "New Set",
    collectorNumber: "2",
    lang: "en",
    frame: "2015",
    borderColor: "black",
    fullArt: false,
    promo: false,
    finishes: ["nonfoil"],
    releasedAt: "2024-01-01",
    faces: [{ name: "Card", images: { small: "/new.jpg", normal: "/new.jpg" } }],
    relatedTokens: [],
  },
  {
    id: "old",
    name: "Card",
    set: "old",
    setName: "Old Set",
    collectorNumber: "1",
    lang: "en",
    frame: "2015",
    borderColor: "black",
    fullArt: false,
    promo: false,
    finishes: ["nonfoil"],
    releasedAt: "2020-01-01",
    faces: [{ name: "Card", images: { small: "/old.jpg", normal: "/old.jpg" } }],
    relatedTokens: [],
  },
] as unknown as import("@they-cant-be-regenerated/domain").CatalogPrinting[];

class MockWorker {
  onmessage: ((event: MessageEvent<ArtWorkerResponse>) => void) | null = null;
  postMessage(message: { type: string }) {
    if (message.type === "load") {
      this.onmessage?.({
        data: {
          type: "ready",
          deck: [
            { identity: "card", name: "Card", quantity: 1, board: "main", foil: false, printings },
            {
              identity: "card-2",
              name: "Other Card",
              quantity: 1,
              board: "main",
              foil: false,
              printings,
            },
          ],
          tokens: [],
        },
      } as unknown as MessageEvent<ArtWorkerResponse>);
    }
  }
  terminate() {}
}

function renderScreen() {
  vi.stubGlobal("Worker", MockWorker);
  return render(<ArtScreen />);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("ArtScreen keyboard shortcuts", () => {
  it("opens an accessible native help dialog from the button and ? key, and closes with Escape", async () => {
    renderScreen();
    const helpButton = await screen.findByRole("button", { name: "Ajuda de atalhos" });
    fireEvent.click(helpButton);
    const dialog = await screen.findByRole("dialog", { name: "Atalhos de teclado" });
    expect(dialog).toHaveAttribute("aria-describedby", "art-help-description");
    expect(screen.getByRole("button", { name: "Fechar ajuda" })).toHaveFocus();
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(dialog).not.toHaveAttribute("open"));
    expect(helpButton).toHaveFocus();
    fireEvent.keyDown(document.body, { key: "?" });
    await waitFor(() => expect(dialog).toHaveAttribute("open"));
  });

  it("does not trigger global shortcuts from controls, focuses search with slash, and clears on Escape", async () => {
    renderScreen();
    await screen.findByRole("button", { name: "Ajuda de atalhos" });
    const search = screen.getByPlaceholderText("Nome, set ou número");
    fireEvent.change(search, { target: { value: "old" } });
    fireEvent.keyDown(search, { key: "ArrowRight" });
    expect(screen.getByText("1 / 2")).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: "/" });
    expect(search).toHaveFocus();
    fireEvent.keyDown(search, { key: "Escape" });
    expect(search).toHaveValue("old");
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(search).toHaveValue("");
  });

  it("selects the newest visible printing with Enter and detaches its listener on unmount", async () => {
    const view = renderScreen();
    await screen.findByRole("button", { name: "Ajuda de atalhos" });
    fireEvent.keyDown(document.body, { key: "Enter" });
    expect(localStorage.getItem("tcbr.art.v1")).toContain('"printingId":"new"');
    fireEvent.keyDown(document.body, { key: "ArrowRight" });
    fireEvent.click(screen.getByRole("button", { name: "Desfazer escolha" }));
    await waitFor(() => {
      const state = JSON.parse(localStorage.getItem("tcbr.art.v1") ?? "{}");
      expect(state.choices).not.toHaveProperty("card");
    });
    view.unmount();
    expect(() => fireEvent.keyDown(window, { key: "ArrowRight" })).not.toThrow();
  });
});
