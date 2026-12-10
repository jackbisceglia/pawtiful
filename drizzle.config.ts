import { defineConfig } from "drizzle-kit";

/**
 * `pnpm db:generate` writes migrations for review and commit. Alchemy applies
 * the committed files on deploy (see the PlanetScale resource), so this
 * config has no credentials and is never used to push or migrate.
 */
export default defineConfig({
  dialect: "postgresql",
  schema: "./packages/core/src/lib/database/definitions/schema.ts",
  out: "./packages/core/migrations",
});
