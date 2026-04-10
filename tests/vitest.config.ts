import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    testTimeout: 120_000,
    hookTimeout: 120_000,
    // Single thread + no isolate: Tryorama/Holochain child processes behave better than forked workers.
    pool: "threads",
    poolOptions: { threads: { singleThread: true } },
    maxConcurrency: 1,
    fileParallelism: false,
    isolate: false,
  },
});
