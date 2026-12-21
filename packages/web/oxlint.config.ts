import { defineConfig } from "oxlint";

import base from "../../oxlint.config.ts";

export default defineConfig({
  extends: [base],
  overrides: [
    {
      files: ["src/ui/**/*.ts", "src/ui/**/*.tsx"],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            patterns: [
              {
                group: [
                  "@pawtiful/**",
                  "**/assets/**",
                  "**/components",
                  "**/components/**",
                  "**/routes",
                  "**/routes/**",
                  "**/storybook",
                  "**/storybook/**",
                  "**/App.*",
                  "**/main.*",
                ],
                message: "Keep UI primitives independent of application code.",
              },
            ],
          },
        ],
      },
    },
  ],
});
