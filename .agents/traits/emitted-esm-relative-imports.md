---
name: emitted-esm-relative-imports
subject: Relative imports and re-exports of TypeScript modules in packages/core and packages/api.
requirement: >
  Use the emitted .js extension in relative specifiers for .ts source modules
  in these packages.
purpose: Keep emitted JavaScript imports resolvable in Node ESM.
---

The [API assembly](../../packages/api/src/index.ts) imports its local health
handler with `./handlers/health.js`.
