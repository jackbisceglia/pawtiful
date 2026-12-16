import { RuleTester } from "oxlint/plugins-dev";
import { effectHttpHandlerRule } from "./effect-http-handler.ts";

const tester = new RuleTester({
  languageOptions: { parserOptions: { lang: "ts" } },
});
const group = (chain: string) =>
  `HttpApiBuilder.group(Api, "items", Effect.fn("group")(function* (routes) { return ${chain}; }));`;
const errors = [{ messageId: "handler" }];

tester.run("pawtiful/effect-http-handler", effectHttpHandlerRule, {
  valid: [
    group('items.map(routes => routes.handle("get", () => true))'),
    {
      filename: "src/__tests__/api.ts",
      code: group('routes.handle("get", () => Effect.void)'),
    },
    group(
      'routes.handle("get", wrap(Effect.fn(function* () { return yield* load(); })))',
    ),
    group(
      'routes.handle("get", Effect.fn("get")(function* (ctx) { return yield* load(ctx); }))',
    ),
    group('routes.handleRaw("get", makeHandler("get")).handle("list", list)'),
    group('other.handle("get", () => true)'),
    'router.handle("get", (ctx) => get(ctx))',
    group(
      'routes.handle("get", Effect.fn(function* () { return yield* load(); }))',
    ),
  ],
  invalid: [
    { code: group('routes.handle("get", (ctx) => load(ctx))'), errors },
    {
      code: group('routes.handle("get", get).handleRaw("list", () => list())'),
      errors,
    },
    {
      code: group(
        'routes.handle("get", authenticated("get", (ctx, id) => load(ctx, id)))',
      ),
      errors,
    },
    {
      code: 'HttpApiBuilder.group(Api, "items", h => h.handle("get", function () { return load(); }))',
      errors,
    },
  ],
});
