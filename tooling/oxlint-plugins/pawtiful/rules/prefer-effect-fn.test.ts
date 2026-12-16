import { RuleTester } from "oxlint/plugins-dev";

import { preferEffectFnRule } from "./prefer-effect-fn.ts";

const tester = new RuleTester({
  languageOptions: { parserOptions: { lang: "ts" } },
});
const error = { messageId: "preferEffectFn" };

tester.run("pawtiful/prefer-effect-fn", preferEffectFnRule, {
  valid: [
    "const handler = Effect.fn(function* (x) { return yield* Effect.succeed(x); });",
    "const handler = Effect.fn('test')(function* (x) { return yield* Effect.succeed(x); });",
    "const handler = Effect.fnUntraced(function* (x) { return yield* Effect.succeed(x); });",
    "it.effect('runs', () => Effect.gen(function* () { return 1; }));",
    "database.transaction(() => Effect.gen(function* () { return 1; }));",
    "const layer = (opts) => Layer.unwrap(Effect.gen(function* () { return opts; }));",
    "const fn = (x) => Effect.succeed(x);",
    "const fn = (x) => { const y = x + 1; return Effect.gen(function* () { return y; }); };",
  ],
  invalid: [
    {
      code: "HttpApiBuilder.group(Api, 'auth', (handlers) => Effect.gen(function* () { return handlers; }));",
      errors: [error],
    },
    {
      code: "const f = (x: number) => Effect.gen(function* () { return yield* Effect.succeed(x); }).pipe(Effect.withSpan('f'));",
      errors: [error],
    },
    {
      code: "const f = (x: number) => { return Effect.gen(function* () { return x; }); };",
      errors: [error],
    },
    {
      code: "function f(x: number) { return Effect.gen(function* () { return x; }); }",
      errors: [error],
    },
    {
      code: "const f = function (x: number) { return Effect.gen(function* () { return x; }); };",
      errors: [error],
    },
  ],
});
