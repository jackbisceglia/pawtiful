import type { AstNode, OxlintRule } from "../shared/oxlint.ts";
import { hasTestSegment, toPosixPath } from "../shared/paths.ts";

function isEffectMethod(node: AstNode | undefined, method: string) {
  return (
    node?.type === "MemberExpression" &&
    !node.computed &&
    node.object.type === "Identifier" &&
    node.object.name === "Effect" &&
    node.property.type === "Identifier" &&
    node.property.name === method
  );
}

export const sharedErrorRecoveryRule = {
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Share repeated conversions of the same imported error tags into defects.",
    },
    messages: {
      repeated:
        "Share the recovery operation across handlers instead of repeating Effect.catchTag with the same imported tags and Effect.die.",
    },
  },
  create(context) {
    const path = toPosixPath(context.filename);
    if (
      !/(?:^|\/)packages\/api\/src\/handlers\//.test(path) ||
      hasTestSegment(path) ||
      /\.(test|spec)\.[cm]?[jt]sx?$/.test(path)
    )
      return {};
    return {
      ImportDeclaration(node) {
        for (const binding of context.sourceCode.getDeclaredVariables(node)) {
          let seen = false;
          for (const { identifier } of binding.references) {
            const call = identifier.parent;
            if (
              call.type !== "CallExpression" ||
              call.arguments.length !== 2 ||
              call.arguments[0] !== identifier ||
              !isEffectMethod(call.callee, "catchTag") ||
              !isEffectMethod(call.arguments[1], "die")
            )
              continue;
            if (seen) {
              context.report({ node: call, messageId: "repeated" });
              break;
            }
            seen = true;
          }
        }
      },
    };
  },
} satisfies OxlintRule;
