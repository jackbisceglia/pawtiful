import { defineConfig } from "oxlint";

import base from "../../oxlint.config.ts";

type Restriction = { readonly group: string[]; readonly message: string };

const restrictImports = (files: string[], ...patterns: Restriction[]) => ({
  files,
  rules: { "no-restricted-imports": ["error", { patterns }] as ["error", { patterns: Restriction[] }] },
});

const servicesOnly = {
  group: ["better-auth", "better-auth/**", "**/layer.js"],
  message: "Use the service. Only main.ts and tests import a layer.",
};

const libStaysShared = {
  group: ["**/features/**", "**/pages/**", "**/components/**", "**/routes/**", "**/App.*", "**/main.*"],
  message: "Keep lib independent of pages and features.",
};

// The last matching entry replaces earlier ones, so each lists all of its restrictions.
export default defineConfig({
  extends: [base],
  overrides: [
    restrictImports(["src/ui/**/*.ts", "src/ui/**/*.tsx"], {
      group: [
        "@pawtiful/**",
        "**/assets/**",
        "**/components",
        "**/components/**",
        "**/features/**",
        "**/routes",
        "**/routes/**",
        "**/storybook",
        "**/storybook/**",
        "**/App.*",
        "**/main.*",
      ],
      message: "Keep UI primitives independent of application code.",
    }),
    restrictImports(
      ["src/features/**/*.ts"],
      servicesOnly,
      {
        group: ["**/pages/**", "**/components/**", "**/App.*", "**/main.*"],
        message: "Pages compose features, not the other way round.",
      },
      {
        group: ["../*/*.component.js", "../*/*.command.js", "../*/*.query.js"],
        message: "Features don't import each other. Compose them in the page.",
      },
    ),
    restrictImports(["src/lib/**/*.ts"], servicesOnly, libStaysShared),
    restrictImports(["src/lib/*/layer.ts"], libStaysShared),
    restrictImports(["src/pages/**/*.ts", "src/components/**/*.ts"], servicesOnly),
  ],
});
