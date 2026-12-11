import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tooling/oxlint-plugins/**/*.test.ts"],
    setupFiles: ["tooling/oxlint-plugins/test-setup.ts"],
  },
});
