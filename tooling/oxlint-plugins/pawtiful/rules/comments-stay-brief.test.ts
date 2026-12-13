import { RuleTester } from "oxlint/plugins-dev";

import { commentsStayBriefRule } from "./comments-stay-brief.ts";

const tester = new RuleTester({
  languageOptions: { parserOptions: { lang: "ts" } },
});
tester.run("pawtiful/comments-stay-brief", commentsStayBriefRule, {
  valid: [
    "/**\n * Public URLs use short IDs.\n */\nconst id = 'abc'",
    "const url = 'https://example.com'; // A\nconst x = 2; // B",
    "const example = `// first\n// second\n/* extra\nlines */`",
    "// Reason\n// oxlint-disable-next-line no-console\nconsole.log(1)",
    "// First\n\n// Second",
    "/* SPDX-License-Identifier: MIT\n * License text\n */",
    "/**\n * @license MIT\n * text\n */",
    "/* eslint-disable\n no-alert, no-console\n */",
    "// @ts-expect-error deliberate\n// example\nconst v: number = false",
  ],
  invalid: [
    {
      code: "/**\n * first\n * second\n */",
      errors: [{ messageId: "jsdoc", line: 1 }],
    },
    { code: "/* first\nsecond */", errors: [{ messageId: "comment" }] },
    {
      code: "// first\n// second\n// third",
      errors: [{ messageId: "comment", line: 2 }],
    },
    {
      code: "function f() {\n  // first\n  // second\n}",
      errors: [{ messageId: "comment", line: 3 }],
    },
  ],
});
