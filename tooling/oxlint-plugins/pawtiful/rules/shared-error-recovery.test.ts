import { RuleTester } from "oxlint/plugins-dev";
import { sharedErrorRecoveryRule } from "./shared-error-recovery.ts";

const tester = new RuleTester({
  languageOptions: { parserOptions: { lang: "ts" } },
});
const filename = "/app/packages/api/src/handlers/items.ts";
const sample = (body: string) => ({
  filename,
  code: `import { tags, others } from "./errors.js"; ${body}`,
});
const recover = "Effect.catchTag(tags, Effect.die)";
const repeated = `handle(load, ${recover}); handle(save, ${recover});`;
tester.run("pawtiful/shared-error-recovery", sharedErrorRecoveryRule, {
  valid: [
    sample(
      `const shared = ${recover}; handle(load, shared); handle(save, shared);`,
    ),
    sample(`${recover}; Effect.catchTag(others, Effect.die);`),
    sample(`${recover}; Effect.catchTag(tags, mapError);`),
    sample(`${recover}; function f(tags) { return ${recover}; }`),
    sample(`${recover}; Effect.catchTag(task, tags, Effect.die);`),
    {
      ...sample(repeated),
      filename: "packages/api/src/handlers/items.test.ts",
    },
    { ...sample(repeated), filename: "packages/core/src/jobs.ts" },
  ],
  invalid: [{ ...sample(repeated), errors: [{ messageId: "repeated" }] }],
});
