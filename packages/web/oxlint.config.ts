import { defineConfig } from "oxlint";

import base from "../../oxlint.config.ts";

type Restriction = { readonly message: string } & ({ readonly group: string[] } | { readonly regex: string });

const restrictImports = (files: string[], ...patterns: Restriction[]) => ({
  files,
  rules: { "no-restricted-imports": ["error", { patterns }] as ["error", { patterns: Restriction[] }] },
});

const servicesOnly = {
  group: ["better-auth", "better-auth/**", "**/layer.js"],
  message: "Use the service. Only main.ts and tests import a layer.",
};

const libNeverDraws = {
  group: ["effect/ui/html", "effect/ui/kit"],
  message: "Draw in a feature, a route or ui. Lib holds services, data and rules.",
};

const libStaysShared = {
  group: ["**/features/**", "**/routes/**", "**/storybook/**", "**/App.*", "**/main.*"],
  message: "Keep lib independent of routes and features.",
};

// The last matching entry replaces earlier ones, so each lists all of its restrictions.
export default defineConfig({
  extends: [base],
  overrides: [
    restrictImports(["src/ui/**/*.ts", "src/ui/**/*.tsx"], servicesOnly, {
      group: [
        "@pawtiful/**",
        "**/features/**",
        "**/lib/**",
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
        group: [
          "**/routes/*/**",
          "**/routes/not-found.js",
          "**/storybook/**",
          "**/App.*",
          "**/main.*",
        ],
        message: "Routes compose features, not the other way round.",
      },
      {
        regex: "^\\.\\./[^.]|/features/",
        message: "Features don't import each other. Compose them in the route.",
      },
    ),
    restrictImports(["src/lib/**/*.ts"], servicesOnly, libStaysShared, libNeverDraws),
    // The app's frame is the one part of lib that draws, and its links need the URLs.
    restrictImports(["src/lib/layout/*.ts"], servicesOnly, {
      group: [
        "**/features/**",
        "**/routes/*/**",
        "**/routes/not-found.js",
        "**/storybook/**",
        "**/App.*",
        "**/main.*",
      ],
      message: "Keep lib independent of pages and features.",
    }),
    restrictImports(["src/lib/*/layer.ts"], libStaysShared, libNeverDraws),
    restrictImports(["src/App.ts"], servicesOnly),
    restrictImports(["src/routes/**/*.ts"], servicesOnly, {
      group: ["**/storybook/**", "**/App.*", "**/main.*"],
      message: "App composes routes, not the other way round.",
    }),
    restrictImports(["src/routes/(dev)/*.ts"], servicesOnly, {
      group: ["**/App.*", "**/main.*"],
      message: "App composes routes, not the other way round.",
    }),
  ],
});
