import { RuleTester } from "oxlint/plugins-dev";

import { typeBeforeValueRule } from "./type-before-value.ts";

const tester = new RuleTester({
  languageOptions: { parserOptions: { lang: "ts" } },
});
const error = { messageId: "typeAfterValue" };

tester.run("pawtiful/type-before-value", typeBeforeValueRule, {
  valid: [
    "export type UserId = typeof UserId.Type;\nexport const UserId = Id.SchemaBranded('UserId');\n",
    "export const onlyValue = 1;\n",
    "export type OnlyType = string;\n",
    "export type First = string;\nexport const Second = 1;\n",
    "export const value = 1;\ntype value = string;\n",
    "export type Alias = string;\nconst Alias = 1;\n",
    "export const { named } = source;\nexport type named = string;\n",
    "const statement = 1;\nexport type statement = string;\n",
  ],
  invalid: [
    {
      code: "export const UserId = Id.SchemaBranded('UserId');\nexport type UserId = typeof UserId.Type;\n",
      errors: [error],
    },
    {
      code: "export const A = 1;\nexport const B = 2;\nexport type A = string;\nexport type B = string;\n",
      errors: [error, error],
    },
    {
      code: "export const Shared = 1;\nexport type Shared = string;\n",
      errors: [{ ...error, data: { name: "Shared" } }],
    },
  ],
});
