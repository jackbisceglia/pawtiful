import { RuleTester } from "oxlint/plugins-dev";

import { contractImportsRule } from "./contract-imports.ts";

const tester = new RuleTester({
  languageOptions: { parserOptions: { lang: "ts" } },
});

const schedule = "packages/core/src/modules/locations/contract/schedule.ts";
const usersSchema = "packages/core/src/modules/users/contract/schema.ts";
const usersErrors = "packages/core/src/modules/users/contract/errors.ts";
const eventsVariants =
  "packages/core/src/modules/events/contract/variants/implicit.ts";
const apiContract = "packages/core/src/modules/api/contract/index.ts";

tester.run("pawtiful/contract-imports", contractImportsRule, {
  valid: [
    {
      filename: schedule,
      code: 'import { Location } from "./schema.js";\nimport { EventWithVisits } from "../../visits/contract/schema.js";\n',
    },
    {
      filename: schedule,
      code: 'import type { SQL } from "drizzle-orm";\nexport type { locationsTable } from "./sql.js";\n',
    },
    {
      filename:
        "packages/core/src/modules/locations/contract/__tests__/schedule.ts",
      code: 'import { fromRow } from "../../impl/row.js";\n',
    },
    {
      filename: usersSchema,
      code: 'import { Schema } from "effect";\nimport { UserId } from "../../../lib/id/service.js";\n',
    },
    {
      filename: usersSchema,
      code: 'import { GuestId } from "../../guests/contract/schema.js";\n',
    },
    {
      filename: usersErrors,
      code: 'import { Schema } from "effect";\nimport { UserId } from "./schema.js";\n',
    },
    {
      filename: eventsVariants,
      code: 'import { Schema } from "effect";\n',
    },
    {
      filename: "packages/core/src/modules/users/contract/sql.ts",
      code: 'import { index, text } from "drizzle-orm/pg-core";\n',
    },
    {
      filename: "packages/core/src/modules/users/contract/service.ts",
      code: 'import type { DatabaseError } from "../../../lib/database/errors.js";\n',
    },
    {
      filename: "packages/core/src/modules/users/impl/row.ts",
      code: 'import { sql } from "drizzle-orm";\n',
    },
    {
      filename: "packages/core/src/modules/users/impl/layer.ts",
      code: 'import { fromRow } from "./row.js";\n',
    },
    {
      filename: "packages/core/src/modules/visits/impl/__tests__/layer.test.ts",
      code: 'import { usersLayer } from "../../users/impl/layer.js";\n',
    },
    {
      filename: "packages/api/src/handlers/visits.ts",
      code: 'import { usersLayer } from "@pawtiful/core/modules/users/impl/layer.js";\n',
    },
  ],
  invalid: [
    {
      filename: schedule,
      code: 'import { sql } from "drizzle-orm";\n',
      errors: [{ messageId: "drizzleImport" }],
    },
    {
      filename: schedule,
      code: 'export * from "./sql.js";\n',
      errors: [{ messageId: "sqlImport" }],
    },
    {
      filename: schedule,
      code: 'import { fromRow } from "../impl/row.js";\n',
      errors: [{ messageId: "implImport" }],
    },
    {
      filename:
        "packages/core/src/modules/guests/contract/profile.projection.ts",
      code: 'import("./sql.js");\n',
      errors: [{ messageId: "sqlImport" }],
    },
    {
      filename: schedule,
      code: 'import type { VisitRow } from "../../visits/impl/row.js";\n',
      errors: [{ messageId: "crossModuleImpl" }],
    },
    {
      filename: usersSchema,
      code: 'import { text } from "drizzle-orm/pg-core";\n',
      errors: [{ messageId: "drizzleImport" }],
    },
    {
      filename: usersErrors,
      code: 'import { sql } from "drizzle-orm";\n',
      errors: [{ messageId: "drizzleImport" }],
    },
    {
      filename: eventsVariants,
      code: 'import { pgTable } from "drizzle-orm/pg-core";\n',
      errors: [{ messageId: "drizzleImport" }],
    },
    {
      filename: usersSchema,
      code: 'import { usersTable } from "./sql.js";\n',
      errors: [{ messageId: "sqlImport" }],
    },
    {
      filename: usersErrors,
      code: 'import { table } from "../sql";\n',
      errors: [{ messageId: "sqlImport" }],
    },
    {
      filename: usersErrors,
      code: 'import { SqlError } from "effect/sql";\n',
      errors: [{ messageId: "sqlImport" }],
    },
    {
      filename: usersSchema,
      code: 'import { fromRow } from "../impl/row.js";\n',
      errors: [{ messageId: "implImport" }],
    },
    {
      filename: apiContract,
      code: 'import { usersLayer } from "../../users/impl/layer.js";\n',
      errors: [{ messageId: "implImport" }],
    },
    {
      filename: "packages/core/src/modules/events/contract/service.ts",
      code: 'import { usersLayer } from "../../users/impl/layer.js";\n',
      errors: [{ messageId: "crossModuleImpl" }],
    },
    {
      filename: "packages/core/src/modules/events/impl/layer.ts",
      code: 'import { usersLayer } from "../../users/impl/layer.js";\n',
      errors: [{ messageId: "crossModuleImpl" }],
    },
    {
      filename: "packages/core/src/modules/users/contract/service.ts",
      code: 'export type { UsersLayer } from "../../events/impl/layer.js";\n',
      errors: [{ messageId: "crossModuleImpl" }],
    },
    {
      filename: "packages/core/src/modules/users/impl/layer.ts",
      code: 'async function load() {\n  return import("../../events/impl/layer.js");\n}\n',
      errors: [{ messageId: "crossModuleImpl" }],
    },
  ],
});
