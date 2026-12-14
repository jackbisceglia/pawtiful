---
name: caller-facing-jsdoc
subject: Existing JSDoc on declarations in source code.
requirement: Read the first sentence on its own. It must say what the
  declaration provides or does for the caller. Flag a comment that gives only a
  timing detail, side effect, exception or implementation step. A service
  summary covers the whole service. Allow one short additional sentence for a
  caller-visible constraint or consequence. Put side effects on the method,
  limits on the field and error semantics on the error. Remove comments that
  only repeat a name, signature or validation code. Keep implementation
  rationale beside the code it explains.
applicability: Ignore absent JSDoc, license notices and tooling directives. A
  type or error can be documented by explaining what it represents or when it
  occurs.
purpose: Make editor hovers useful at the point of use.
---
For a database layer factory:
Flag: "Opens the pool on first use and closes it when the scope ends."
Keep: "Builds a PostgreSQL layer from a connection URL. Each scope opens its pool on demand."
Keep: "Builds a PostgreSQL layer from a Worker’s Hyperdrive binding."

An ownership error can explain when a record is treated as missing. That policy alone is not a service summary.