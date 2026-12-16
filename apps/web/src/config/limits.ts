export const limits = {
  apiRequestTimeoutMs: 10_000,
  imageRequestTimeoutMs: 15_000,
  indexedDbTimeoutMs: 5_000,
  imageCacheBytes: 500 * 1024 * 1024,
  logBufferSize: 2_000,
  maxLogEvents: 2_000,
} as const;
