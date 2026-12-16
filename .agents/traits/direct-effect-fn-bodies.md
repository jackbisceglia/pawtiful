---
name: direct-effect-fn-bodies
subject: Named Effect service operations that return a single existing Effect.
requirement: Keep the named Effect.fn tracing boundary. Use an arrow returning
  the Effect directly when a generator would only return yield* of that Effect.
  Keep a generator when sequencing steps or when needed for type inference.
purpose: Preserve operation names in traces without adding unnecessary generator syntax.
---
