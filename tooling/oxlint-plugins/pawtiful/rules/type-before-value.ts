import type {
  ExportNamedDeclaration,
  Identifier,
  Node,
  Program,
  Rule,
  RuleContext,
  TSTypeAliasDeclaration,
  VariableDeclaration,
} from "../shared/types.ts";

function exportedDeclaration(statement: Node): Node | null {
  if (statement.type !== "ExportNamedDeclaration") return null;
  return (statement as ExportNamedDeclaration).declaration;
}

/**
 * Require the companion type alias of an exported value to be declared first.
 *
 * The repository convention is:
 *
 * ```ts
 * export type UserId = typeof UserId.Type;
 * export const UserId = Id.SchemaBranded("UserId");
 * ```
 */
export const typeBeforeValueRule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Require an exported type alias to be declared before its same-named exported const value.",
    },
    messages: {
      typeAfterValue:
        "Declare `export type {{name}}` before `export const {{name}}` so the value's companion type is defined first.",
    },
  },
  create(context: unknown) {
    const { report } = context as RuleContext;

    return {
      Program(node: Node) {
        const program = node as Program;
        const typeIndexes = new Map<string, number>();
        const valueDeclarations = new Map<
          string,
          { index: number; node: Identifier }
        >();

        program.body.forEach((statement, index) => {
          const declaration = exportedDeclaration(statement);
          if (declaration === null) return;

          if (declaration.type === "TSTypeAliasDeclaration") {
            const typeAlias = declaration as TSTypeAliasDeclaration;
            typeIndexes.set(typeAlias.id.name, index);
            return;
          }

          if (declaration.type !== "VariableDeclaration") return;
          const variable = declaration as VariableDeclaration;
          if (variable.kind !== "const") return;

          for (const declarator of variable.declarations) {
            if (declarator.id.type !== "Identifier") continue;
            const identifier = declarator.id as Identifier;
            valueDeclarations.set(identifier.name, { index, node: identifier });
          }
        });

        for (const [name, value] of valueDeclarations) {
          const typeIndex = typeIndexes.get(name);
          if (typeIndex === undefined || typeIndex <= value.index) continue;
          report({
            node: value.node,
            messageId: "typeAfterValue",
            data: { name },
          });
        }
      },
    };
  },
} satisfies Rule;
