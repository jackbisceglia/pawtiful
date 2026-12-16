import type { AstNode, OxlintRule } from "../shared/oxlint.ts";
import { hasTestSegment } from "../shared/paths.ts";

function receiverOfHandle(node: AstNode): AstNode | undefined {
  if (node.type !== "CallExpression") return;
  const { callee } = node;
  if (
    callee.type === "MemberExpression" &&
    !callee.computed &&
    callee.property.type === "Identifier" &&
    (callee.property.name === "handle" || callee.property.name === "handleRaw")
  ) {
    return callee.object;
  }
}

function groupCallback(node: AstNode) {
  if (node.type !== "CallExpression") return;
  const { callee } = node;
  if (
    callee.type !== "MemberExpression" ||
    callee.computed ||
    callee.object.type !== "Identifier" ||
    callee.object.name !== "HttpApiBuilder" ||
    callee.property.type !== "Identifier" ||
    callee.property.name !== "group"
  )
    return;

  const builder = node.arguments[2];
  const callback =
    builder?.type === "CallExpression" ? builder.arguments[0] : builder;
  if (
    callback?.type !== "ArrowFunctionExpression" &&
    callback?.type !== "FunctionExpression"
  )
    return;
  return callback;
}

function isInline(node: AstNode) {
  return (
    node.type === "ArrowFunctionExpression" ||
    (node.type === "FunctionExpression" && !node.generator && !node.id)
  );
}

export const effectHttpHandlerRule = {
  meta: {
    type: "suggestion",
    docs: {
      description: "Use Effect.fn for inline HttpApiBuilder endpoint handlers.",
    },
    messages: {
      handler:
        "Define the endpoint with Effect.fn(function* (...) { ... }) or pass an existing handler. Keep request logic in the handler.",
    },
  },
  create(context) {
    if (
      hasTestSegment(context.filename) ||
      /\.(test|spec)\.[cm]?[jt]sx?$/.test(context.filename)
    )
      return {};
    const handlers = new WeakSet<AstNode>();
    return {
      CallExpression(node) {
        const group = groupCallback(node);
        if (group) {
          const parameter = group.params[0];
          if (parameter?.type !== "Identifier") return;
          const binding = context.sourceCode
            .getDeclaredVariables(group)
            .find((variable) => variable.identifiers.includes(parameter));
          for (const ref of binding?.references ?? [])
            handlers.add(ref.identifier);
          return;
        }
        let receiver = receiverOfHandle(node);
        const handler = node.arguments[1];
        if (!receiver || !handler) return;
        const callback = isInline(handler)
          ? handler
          : handler.type === "CallExpression" &&
              handler.callee.type === "Identifier"
            ? handler.arguments.at(-1)
            : undefined;
        if (!callback || !isInline(callback)) return;

        while (receiver.type === "CallExpression") {
          receiver = receiverOfHandle(receiver);
          if (!receiver) return;
        }
        if (handlers.has(receiver)) {
          context.report({ node: callback, messageId: "handler" });
        }
      },
    };
  },
} satisfies OxlintRule;
