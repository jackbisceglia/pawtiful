import { RuleTester } from "oxlint/plugins-dev";
import { sharedApiRoutesRule } from "./shared-api-routes.ts";

const tester = new RuleTester({
  languageOptions: { parserOptions: { lang: "ts" } },
});
const filename = "/app/packages/api/src/routes.ts";
const sample = (body: string) => ({
  filename,
  code: `import { HttpRouter as Router } from "effect/http"; ${body}`,
});
const errors = [{ messageId: "direct" }];
tester.run("pawtiful/shared-api-routes", sharedApiRoutesRule, {
  valid: [
    sample('Router.route("GET", "/apiary", forward)'),
    sample('Router.add("GET", "/internal", forward)'),
    sample(
      'Router.use(r => things.map(r => r.add("GET", "/api/items", forward)))',
    ),
    sample('other.add("GET", "/api/items", forward)'),
    sample('Router.use(r => r.add("GET", endpoint.path, forward))'),
    sample(
      'HttpApiBuilder.group(Api, "items", h => h.handleRaw("get", forward))',
    ),
    {
      ...sample('Router.route("GET", "/api/items", stub)'),
      filename: "/app/packages/api/src/__tests__/routes.ts",
    },
    {
      ...sample('Router.route("GET", "/api/items", stub)'),
      filename: "/app/packages/web/src/routes.ts",
    },
  ],
  invalid: [
    {
      ...sample(
        'Router.addAll([Router.route("GET", "/api/items/*", forward)])',
      ),
      errors,
    },
    {
      ...sample(
        'Router.use(Effect.fnUntraced(function* (r) { yield* r.add("POST", "/api/items", forward); }))',
      ),
      errors,
    },
    {
      ...sample('Router.use(r => r.add("GET", "/api/items", forward))'),
      errors,
    },
    {
      filename,
      code: 'import * as Router from "effect/http/HttpRouter"; Router.add("GET","/api",forward)',
      errors,
    },
  ],
});
