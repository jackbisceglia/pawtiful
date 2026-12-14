---
name: inline-comment-purpose
subject: Inline comments in source code, including contracts, schemas, services
  and tests.
requirement: Keep inline comments only when they explain a reason not inferable
  from the surrounding code for choosing an implementation over an otherwise
  reasonable alternative, requiring operations to occur in a particular order,
  or using a workaround for an external dependency or known bug. Remove
  narration, review history, restatements of names, signatures, validators or
  queries, and comments describing what code does, how a dependency works, or
  what data represents.
applicability: Includes inline comments on exported declarations and public
  APIs. Excludes JSDoc and required tooling or license directives.
purpose: Keep implementation decisions and ordering constraints visible without
  narrating the code, while preserving reasons a future edit could accidentally
  invalidate.
---
Remove: `// The driver reports the constraint name several causes below the Drizzle error.`

Keep: `// Lock Guests before Visits to avoid deadlocks with Guests.archive.`

Keep: `// Keep this ID stable across reseeds so printed QR codes still work.`