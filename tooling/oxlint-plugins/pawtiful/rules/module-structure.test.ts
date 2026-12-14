import { RuleTester } from "oxlint/plugins-dev";

import { moduleStructureRule } from "./module-structure.ts";

const tester = new RuleTester({
  languageOptions: { parserOptions: { lang: "ts" } },
});
const code = "export const value = 1;\n";

tester.run("pawtiful/module-structure", moduleStructureRule, {
  valid: [
    "packages/core/src/modules/users/contract/schema.ts",
    "packages/core/src/modules/users/contract/errors.ts",
    "packages/core/src/modules/users/contract/service.ts",
    "packages/core/src/modules/users/contract/sql.ts",
    "packages/core/src/modules/events/contract/variants/implicit.ts",
    "packages/core/src/modules/events/contract/variants/deep/nested.ts",
    "packages/core/src/modules/users/impl/row.ts",
    "packages/core/src/modules/users/impl/layer.ts",
    "packages/core/src/modules/users/impl/__tests__/layer.test.ts",
    "packages/core/src/modules/users/impl/__tests__/helpers/fakes.ts",
    "packages/core/src/lib/database/definitions/schema.ts",
    "packages/api/src/auth/sql.ts",
  ].map((filename) => ({ code, filename })),
  invalid: [
    {
      code,
      filename: "packages/core/src/modules/users/schema.ts",
      errors: [{ messageId: "topLevelFile" }],
    },
    {
      code,
      filename: "packages/core/src/modules/users/index.ts",
      errors: [{ messageId: "topLevelFile" }],
    },
    {
      code,
      filename: "packages/core/src/modules/users/shared/schema.ts",
      errors: [{ messageId: "unexpectedDirectory" }],
    },
    {
      code,
      filename: "packages/core/src/modules/users/contract/nested/schema.ts",
      errors: [{ messageId: "misplacedContractFile" }],
    },
    {
      code,
      filename: "packages/core/src/modules/users/impl/schema.ts",
      errors: [{ messageId: "misplacedContractFile" }],
    },
    {
      code,
      filename: "packages/core/src/modules/users/contract/row.ts",
      errors: [{ messageId: "misplacedImplFile" }],
    },
    {
      code,
      filename: "packages/core/src/modules/users/impl/nested/layer.ts",
      errors: [{ messageId: "misplacedImplFile" }],
    },
  ],
});
