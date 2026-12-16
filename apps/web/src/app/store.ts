import { create } from "zustand";

export type StudioRoute = "import" | "art" | "export";

interface StudioState {
  currentRoute: StudioRoute;
  setRoute: (route: StudioRoute) => void;
}

export const useStudioStore = create<StudioState>((set) => ({
  currentRoute: "import",
  setRoute: (currentRoute) => set({ currentRoute }),
}));
