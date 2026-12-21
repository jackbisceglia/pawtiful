import { defineConfig } from "oxlint";

import base from "../../oxlint.config.ts";

export default defineConfig({
  extends: [base],
  overrides: [
    {
      files: ["src/ui/**/*.ts"],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            patterns: [
              {
                group: ["**/components", "**/components/**"],
                message: "Keep UI primitives independent of application components.",
              },
            ],
          },
        ],
      },
    },
  ],
});
