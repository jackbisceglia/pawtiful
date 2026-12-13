import { modulePathOf } from "../shared/paths.ts";
import type { AstNode, OxlintRule } from "../shared/oxlint.ts";

function calls(
  node: AstNode | undefined | null,
  owner: string,
  method: string,
): node is Extract<AstNode, { type: "CallExpression" }> {
  if (node?.type !== "CallExpression") return false;
  const { callee } = node;
  return (
    callee.type === "MemberExpression" &&
    !callee.computed &&
    callee.object.type === "Identifier" &&
    callee.object.name === owner &&
    callee.property.type === "Identifier" &&
    callee.property.name === method
  );
}

function indexes(node: AstNode | undefined, owner: string, key: string) {
  return (
    node?.type === "TSIndexedAccessType" &&
    node.objectType.type === "TSTypeReference" &&
    node.objectType.typeName.type === "Identifier" &&
    node.objectType.typeName.name === owner &&
    node.indexType.type === "TSLiteralType" &&
    node.indexType.literal.type === "Literal" &&
    node.indexType.literal.value === key
  );
}

function serviceDefinition(node: AstNode) {
  if (!calls(node, "Layer", "effect")) return;
  const service = node.arguments.at(0);
  const build = node.arguments.at(1);
  if (service?.type !== "Identifier" || !calls(build, "Effect", "gen")) return;

  const make = build.arguments.at(0);
  if (make?.type !== "FunctionExpression" || !make.generator || !make.body)
    return;
  const body = make.body.body;
  const last = body.at(-1);
  if (
    last?.type !== "ReturnStatement" ||
    !calls(last.argument, service.name, "of")
  )
    return;
  const api = last.argument.arguments.at(0);
  if (api?.type !== "ObjectExpression") return;

  const fields = new Map<string, string>();
  for (const prop of api.properties) {
    if (
      prop.type === "Property" &&
      !prop.computed &&
      prop.key.type === "Identifier" &&
      prop.value.type === "Identifier"
    ) {
      fields.set(prop.value.name, prop.key.name);
    }
  }
  return { service, body, fields };
}

function isMethod(init: AstNode) {
  if (
    init.type === "ArrowFunctionExpression" ||
    init.type === "FunctionExpression"
  )
    return true;
  const fn =
    init.type === "CallExpression" && init.callee.type === "CallExpression"
      ? init.callee
      : init;
  return calls(fn, "Effect", "fn") || calls(fn, "Effect", "fnUntraced");
}

export const serviceMethodTypesRule = {
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Type exposed Effect methods from the module's Service alias.",
    },
    messages: {
      alias: 'Declare type Service = {{service}}["Service"] at module scope.',
      method: 'Annotate {{name}} with Service["{{key}}"].',
    },
  },
  create(context) {
    if (modulePathOf(context.filename)?.rest !== "impl/layer.ts") return {};
    return {
      CallExpression(node) {
        const definition = serviceDefinition(node);
        if (!definition) return;
        const { service, body, fields } = definition;
        const alias = context.sourceCode.ast.body.find(
          (s) => s.type === "TSTypeAliasDeclaration" && s.id.name === "Service",
        );
        for (const statement of body) {
          if (statement.type !== "VariableDeclaration") continue;
          for (const { id, init } of statement.declarations) {
            if (id.type !== "Identifier" || !init) continue;
            const key = fields.get(id.name);
            if (!key || !isMethod(init)) continue;

            if (
              alias?.type !== "TSTypeAliasDeclaration" ||
              !indexes(alias.typeAnnotation, service.name, "Service")
            ) {
              context.report({
                node: alias ?? service,
                messageId: "alias",
                data: { service: service.name },
              });
              return;
            }
            if (!indexes(id.typeAnnotation?.typeAnnotation, "Service", key)) {
              context.report({
                node: id,
                messageId: "method",
                data: { name: id.name, key },
              });
            }
          }
        }
      },
    };
  },
} satisfies OxlintRule;
