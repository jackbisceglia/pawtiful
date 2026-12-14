import { RuleTester } from "oxlint/plugins-dev";

import { serviceMethodTypesRule } from "./service-method-types.ts";

const tester = new RuleTester({
  languageOptions: { parserOptions: { lang: "ts" } },
});
const filename = "/repo/packages/core/src/modules/visits/impl/layer.ts";
const alias = 'type Service = Visits["Service"];';
const method = 'Effect.fn("Visits.get")(function* () {})';
const layer = (members: string, fields = "get", types = alias) => `
  ${types}
  export const VisitsLayer = Layer.effect(Visits, Effect.gen(function*() {
    ${members}
    return Visits.of({ ${fields} });
  }));
`;
const ok = (code: string) => ({ filename, code });
const bad = (code: string, messageId: string) => ({
  filename,
  code,
  errors: [{ messageId }],
});

tester.run("pawtiful/service-method-types", serviceMethodTypesRule, {
  valid: [
    ok(
      layer(`const helper = ${method}; const get: Service['get'] = ${method};`),
    ),
    ok(layer('const read: Service["get"] = () => 1;', "get: read")),
    ok(layer("const get = Effect.gen(function* () {});", "get", "")),
    ok(layer("const get = makeMethod();", "...methods, get", "")),
    ok(layer("", "get: () => 1", "")),
    ok("const get = () => 1; Visits.of({get})"),
    {
      filename: "/repo/packages/api/src/auth.ts",
      code: layer("const get = () => 1;"),
    },
  ],
  invalid: [
    bad(layer(`const get = ${method};`, "get", ""), "alias"),
    bad(
      layer(
        "const get: Service['get'] = () => 1;",
        "get",
        "type Service = Users['Service'];",
      ),
      "alias",
    ),
    bad(
      layer(
        `const get: Get = ${method};`,
        "get",
        alias + "type Get = Service['get'];",
      ),
      "method",
    ),
    bad(layer(`const get: Service['list'] = ${method};`), "method"),
    bad(layer("const get = Effect.fnUntraced(function*() {});"), "method"),
    bad(layer("const read = () => 1;", "get: read"), "method"),
  ],
});
