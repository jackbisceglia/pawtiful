import {
  containsImplSegment,
  hasTestSegment,
  implModuleOf,
  isDrizzleSpecifier,
  isProjectionContract,
  isRestrictedContractFile,
  isSqlModuleSpecifier,
  modulePathOf,
  resolveImport,
} from "../shared/paths.ts";

import type {
  ExportAllDeclaration,
  ExportNamedDeclaration,
  ImportDeclaration,
  ImportExpression,
  Node,
  Rule,
  RuleContext,
  StringLiteral,
} from "../shared/types.ts";

export const contractImportsRule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Forbid drizzle-orm, SQL and impl/ imports in browser-safe contracts, and cross-module impl/ imports.",
    },
    messages: {
      drizzleImport:
        "Browser-safe contract code must not import `{{source}}`; keep Drizzle tables in `contract/sql.ts` and mapping code in `impl/`.",
      sqlImport:
        "Browser-safe contract code must not import the SQL module `{{source}}`; depend on `schema.js` or `errors.js` instead.",
      implImport:
        "Browser-safe contract code must not import `impl/` code (`{{source}}`).",
      crossModuleImpl:
        "A module must not import another module's `impl/` (`{{source}}`); import its `contract/` instead.",
    },
  },
  create(context: unknown) {
    const { filename, report } = context as RuleContext;
    const restricted = isRestrictedContractFile(filename);
    const importer = modulePathOf(filename);
    const projection = importer !== null && isProjectionContract(importer.rest);

    const checkSpecifier = (
      node: Node,
      specifier: string,
      typeOnly = false,
    ): void => {
      const resolved = resolveImport(filename, specifier);

      if (restricted || (projection && !typeOnly)) {
        if (isDrizzleSpecifier(specifier)) {
          report({
            node,
            messageId: "drizzleImport",
            data: { source: specifier },
          });
          return;
        }
        if (isSqlModuleSpecifier(specifier)) {
          report({ node, messageId: "sqlImport", data: { source: specifier } });
          return;
        }
        if (containsImplSegment(resolved)) {
          report({
            node,
            messageId: "implImport",
            data: { source: specifier },
          });
          return;
        }
      }

      if (importer === null || hasTestSegment(importer.rest)) return;

      const targetModule = implModuleOf(resolved);
      if (targetModule !== null && targetModule !== importer.module) {
        report({
          node,
          messageId: "crossModuleImpl",
          data: { source: specifier },
        });
      }
    };

    return {
      ImportDeclaration(node: Node) {
        const declaration = node as ImportDeclaration;
        checkSpecifier(
          declaration,
          declaration.source.value,
          declaration.importKind === "type",
        );
      },
      ExportNamedDeclaration(node: Node) {
        const declaration = node as ExportNamedDeclaration;
        if (declaration.source === null) return;
        checkSpecifier(
          declaration,
          declaration.source.value,
          declaration.exportKind === "type",
        );
      },
      ExportAllDeclaration(node: Node) {
        const declaration = node as ExportAllDeclaration;
        checkSpecifier(
          declaration,
          declaration.source.value,
          declaration.exportKind === "type",
        );
      },
      ImportExpression(node: Node) {
        const expression = node as ImportExpression;
        const source = expression.source;
        if (source.type !== "Literal") return;
        const literal = source as StringLiteral;
        checkSpecifier(expression, literal.value);
      },
    };
  },
} satisfies Rule;
