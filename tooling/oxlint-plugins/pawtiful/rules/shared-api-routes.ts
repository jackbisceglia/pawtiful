import type { AstNode, OxlintRule } from "../shared/oxlint.ts";
import { hasTestSegment, toPosixPath } from "../shared/paths.ts";

export const sharedApiRoutesRule = {
  meta: {
    type: "problem",
    docs: {
      description: "Keep API route declarations in the shared HTTP contract.",
    },
    messages: {
      direct:
        "Declare this route in the shared HttpApi and implement it with HttpApiBuilder. Use handleRaw for passthrough requests.",
    },
  },
  create(context) {
    const path = toPosixPath(context.filename);
    if (
      !/(?:^|\/)packages\/api\/src\//.test(path) ||
      hasTestSegment(path) ||
      /\.(test|spec)\.[cm]?[jt]sx?$/.test(path)
    )
      return {};
    const modules = new WeakSet<AstNode>();
    const routers = new WeakSet<AstNode>();

    function track(owner: AstNode, id: AstNode, target: WeakSet<AstNode>) {
      for (const variable of context.sourceCode.getDeclaredVariables(owner)) {
        if (variable.identifiers.some((identifier) => identifier === id)) {
          for (const ref of variable.references) target.add(ref.identifier);
        }
      }
    }

    return {
      Program(node) {
        for (const item of node.body) {
          if (item.type !== "ImportDeclaration") continue;
          for (const spec of item.specifiers) {
            if (
              (item.source.value === "effect/http" &&
                spec.type === "ImportSpecifier" &&
                spec.imported.type === "Identifier" &&
                spec.imported.name === "HttpRouter") ||
              (item.source.value === "effect/http/HttpRouter" &&
                spec.type === "ImportNamespaceSpecifier")
            ) {
              track(item, spec.local, modules);
            }
          }
        }
      },
      CallExpression(node) {
        const { callee } = node;
        if (
          callee.type !== "MemberExpression" ||
          callee.computed ||
          callee.property.type !== "Identifier"
        )
          return;
        const method = callee.property.name;
        const isModule = modules.has(callee.object);
        if (isModule && method === "use") {
          const arg = node.arguments[0];
          const fn = arg?.type === "CallExpression" ? arg.arguments[0] : arg;
          if (
            fn?.type === "ArrowFunctionExpression" ||
            fn?.type === "FunctionExpression"
          ) {
            const param = fn.params[0];
            if (param?.type === "Identifier") track(fn, param, routers);
          }
          return;
        }
        const registersRoute =
          (isModule && method === "route") ||
          (method === "add" && (isModule || routers.has(callee.object)));
        if (!registersRoute) return;
        const route = node.arguments[1];
        if (
          route?.type === "Literal" &&
          typeof route.value === "string" &&
          /^\/api(?:\/|$)/.test(route.value)
        ) {
          context.report({ node: route, messageId: "direct" });
        }
      },
    };
  },
} satisfies OxlintRule;
