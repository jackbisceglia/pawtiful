import { contractImportsRule } from "./rules/contract-imports.ts";
import { moduleStructureRule } from "./rules/module-structure.ts";
import { typeBeforeValueRule } from "./rules/type-before-value.ts";

/** Repository-specific Oxlint rules for the `contract/` + `impl/` module layout. */
const pawtifulPlugin = {
  meta: { name: "pawtiful" },
  rules: {
    "contract-imports": contractImportsRule,
    "module-structure": moduleStructureRule,
    "type-before-value": typeBeforeValueRule,
  },
};

export default pawtifulPlugin;
