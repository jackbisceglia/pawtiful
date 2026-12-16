import { effectHttpHandlerRule } from "./rules/effect-http-handler.ts";
import { commentsStayBriefRule } from "./rules/comments-stay-brief.ts";
import { contractImportsRule } from "./rules/contract-imports.ts";
import { moduleStructureRule } from "./rules/module-structure.ts";
import { preferEffectFnRule } from "./rules/prefer-effect-fn.ts";
import { serviceMethodTypesRule } from "./rules/service-method-types.ts";
import { sharedApiRoutesRule } from "./rules/shared-api-routes.ts";
import { sharedErrorRecoveryRule } from "./rules/shared-error-recovery.ts";
import { typeBeforeValueRule } from "./rules/type-before-value.ts";

const pawtifulPlugin = {
  meta: { name: "pawtiful" },
  rules: {
    "effect-http-handler": effectHttpHandlerRule,
    "comments-stay-brief": commentsStayBriefRule,
    "contract-imports": contractImportsRule,
    "module-structure": moduleStructureRule,
    "prefer-effect-fn": preferEffectFnRule,
    "service-method-types": serviceMethodTypesRule,
    "shared-api-routes": sharedApiRoutesRule,
    "shared-error-recovery": sharedErrorRecoveryRule,
    "type-before-value": typeBeforeValueRule,
  },
};

export default pawtifulPlugin;
