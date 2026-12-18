/// <reference lib="webworker" />

import { resolveCatalogStream } from "./art.worker-stream";
import type { ArtWorkerRequest, ArtWorkerResponse } from "./protocol";

const scope = self as DedicatedWorkerGlobalScope;
let cancelled = false;
const send = (message: ArtWorkerResponse) => scope.postMessage(message);

scope.onmessage = (event: MessageEvent<ArtWorkerRequest>) => {
  if (event.data.type === "cancel") {
    cancelled = true;
    return;
  }
  const imported = event.data.imported;
  cancelled = false;
  void (async () => {
    try {
      const result = await resolveCatalogStream(imported, {
        fetcher: (url) => fetch(url, { cache: "force-cache" }),
        isCancelled: () => cancelled,
        onProgress: (loaded) => send({ type: "progress", loaded }),
      });
      if (!cancelled) send({ type: "ready", ...result });
    } catch (e) {
      if (!cancelled)
        send({ type: "error", message: e instanceof Error ? e.message : "Falha no catálogo." });
    }
  })();
};
