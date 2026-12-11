/**
 * Minimal structural types for the ESTree nodes the `pawtiful` rules inspect.
 *
 * `@oxlint/plugins` is not a dependency of this repository, so the plugin cannot
 * import Oxlint's rich AST types. These shapes deliberately model only the
 * properties each rule reads; every rule narrows the generic `Node` it receives
 * through a cast at the visitor boundary.
 */

export interface Node {
  readonly type: string;
}

export interface Identifier extends Node {
  readonly type: "Identifier";
  readonly name: string;
}

export interface StringLiteral extends Node {
  readonly type: "Literal";
  readonly value: string;
}

export interface VariableDeclarator extends Node {
  readonly type: "VariableDeclarator";
  readonly id: Node;
}

export interface VariableDeclaration extends Node {
  readonly type: "VariableDeclaration";
  readonly kind: "var" | "let" | "const" | "using" | "await using";
  readonly declarations: readonly VariableDeclarator[];
}

export interface TSTypeAliasDeclaration extends Node {
  readonly type: "TSTypeAliasDeclaration";
  readonly id: Identifier;
}

export interface ImportDeclaration extends Node {
  readonly type: "ImportDeclaration";
  readonly source: StringLiteral;
}

export interface ExportNamedDeclaration extends Node {
  readonly type: "ExportNamedDeclaration";
  readonly declaration: Node | null;
  readonly source: StringLiteral | null;
}

export interface ExportAllDeclaration extends Node {
  readonly type: "ExportAllDeclaration";
  readonly source: StringLiteral;
}

export interface ImportExpression extends Node {
  readonly type: "ImportExpression";
  readonly source: Node;
}

export interface Program extends Node {
  readonly type: "Program";
  readonly body: readonly Node[];
}

export interface ReportDiagnostic {
  readonly node?: Node;
  readonly messageId: string;
  readonly data?: Readonly<Record<string, string>>;
}

/** The subset of Oxlint's rule context the `pawtiful` rules depend on. */
export interface RuleContext {
  readonly filename: string;
  report(diagnostic: ReportDiagnostic): void;
}

/**
 * Visitor functions the rules implement. Typing each node as the structural
 * `Node` keeps the object assignable to Oxlint's stricter `VisitorObject`.
 */
export interface Visitor {
  Program?: (node: Node) => void;
  ImportDeclaration?: (node: Node) => void;
  ExportNamedDeclaration?: (node: Node) => void;
  ExportAllDeclaration?: (node: Node) => void;
  ImportExpression?: (node: Node) => void;
}

export interface Rule {
  readonly meta: {
    readonly type: "problem" | "suggestion" | "layout";
    readonly docs: { readonly description: string };
    readonly messages: Readonly<Record<string, string>>;
  };
  create(context: unknown): Visitor;
}
