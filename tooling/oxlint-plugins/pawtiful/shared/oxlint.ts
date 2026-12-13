import type { RuleTester } from "oxlint/plugins-dev";

export type OxlintRule = Parameters<RuleTester["run"]>[1];
type OxlintVisitor = ReturnType<NonNullable<OxlintRule["create"]>>;
export type AstNode = Parameters<
  NonNullable<OxlintVisitor["CallExpression"]>
>[0]["parent"];
