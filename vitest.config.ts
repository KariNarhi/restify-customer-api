/**
 * @file Vitest configuration.
 */

import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    // Run one test file at a time
    fileParallelism: false,
    // The first run may need to download a MongoDB binary
    hookTimeout: 300_000,
  },
});
