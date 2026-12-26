---
name: generators-for-multi-step-effects
subject: Effect code that runs one step and then uses or follows its result,
  particularly business logic.
requirement: Write effects with more than one step as a generator, using
  Effect.gen or Effect.fn, with each step on its own line. Avoid chaining steps
  with Effect.map, Effect.flatMap, Effect.andThen or Effect.tap.
applicability: Matters most for business logic. Pipes remain appropriate for
  operators that wrap one effect or a whole function, such as error handling,
  provided services, caching, timeouts and spans.
purpose: Let readers follow an operation from top to bottom without tracing
  nested callbacks.
---
Instead of `getSession.pipe(Effect.flatMap(Effect.fromOption(() => new CookiesBlocked())))`:

```ts
Effect.gen(function* () {
  const user = yield* getSession;

  return yield* Effect.fromOption(user, () => new CookiesBlocked());
});
```