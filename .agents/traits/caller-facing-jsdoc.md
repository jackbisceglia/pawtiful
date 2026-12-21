---
name: caller-facing-jsdoc
subject: Existing JSDoc on declarations in source code.
requirement: Read the first sentence on its own. It must say what the
  declaration provides or does for the caller. Flag a comment that gives only a
  timing detail, side effect, exception or implementation step. A service
  summary covers the whole service. Allow one short additional sentence for a
  caller-visible constraint or consequence. Put side effects on the method and
  error semantics on the error. Put a field's contract in its type instead of a
  comment, using a named type for a unit or encoding, a union for options that
  depend on each other, and required fields for requirements. Explain once, at the top
  of the declaration. Comment a single field only for something no type can
  express. Remove comments that only repeat a name, signature or validation
  code. Keep implementation rationale beside the code it explains.
applicability: Ignore absent JSDoc, license notices and tooling directives. A
  type or error can be documented by explaining what it represents or when it
  occurs.
purpose: Make editor hovers useful at the point of use, and keep contracts in
  types the compiler checks.
---
For a database layer factory:
Flag: "Opens the pool on first use and closes it when the scope ends."
Keep: "Builds a PostgreSQL layer from a connection URL. Each scope opens its pool on demand."
Keep: "Builds a PostgreSQL layer from a Worker’s Hyperdrive binding."

An ownership error can explain when a record is treated as missing. That policy alone is not a service summary.

For fields (from the PR #23 review):
Flag: `/** Requires ariaLabel. */ iconOnly?: boolean`. The `ButtonContent` union already requires `ariaLabel` when there's no label.
Flag: `/** Minutes after midnight. */ start: number`. Use `start: MinuteOfDay`, documented once where the type is defined.
Flag: `/** Animates the tile in, for a dog that just joined a row. */ entering?: boolean`. It narrates behaviour.
