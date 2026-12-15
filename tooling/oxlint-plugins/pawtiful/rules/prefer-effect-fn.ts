import type { AstNode, OxlintRule } from "../shared/oxlint.ts";

function isEffectGenCall(node: AstNode | null | undefined): boolean {
  if (node?.type !== "CallExpression") return false;
  const { callee } = node;
  if (callee.type !== "MemberExpression" || callee.computed) return false;
  if (
    callee.object.type === "Identifier" &&
    callee.object.name === "Effect" &&
    callee.property.type === "Identifier" &&
    callee.property.name === "gen"
  ) {
    return true;
  }
  if (
    callee.property.type === "Identifier" &&
    callee.property.name === "pipe"
  ) {
    return isEffectGenCall(callee.object);
  }
  return false;
}

function returnedExpression(body: AstNode | null | undefined): AstNode | null {
  if (!body) return null;
  if (body.type !== "BlockStatement") return body;
  if (body.body.length !== 1) return null;
  const only = body.body[0];
  return only?.type === "ReturnStatement" ? (only.argument ?? null) : null;
}

export const preferEffectFnRule = {
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Prefer Effect.fn / Effect.fnUntraced over parameterized functions that return Effect.gen.",
    },
    messages: {
      preferEffectFn:
        "Use `Effect.fn` or `Effect.fnUntraced` instead of a function returning `Effect.gen`.",
    },
  },
  create(context) {
    function check(
      node: Extract<
        AstNode,
        {
          type:
            | "ArrowFunctionExpression"
            | "FunctionDeclaration"
            | "FunctionExpression";
        }
      >,
    ) {
      if (node.params.length === 0 || node.async) return;
      if (node.type !== "ArrowFunctionExpression" && node.generator) return;
      if (!isEffectGenCall(returnedExpression(node.body))) return;
      context.report({ node, messageId: "preferEffectFn" });
    }

    return {
      ArrowFunctionExpression: check,
      FunctionExpression: check,
      FunctionDeclaration: check,
    };
  },
} satisfies OxlintRule;
