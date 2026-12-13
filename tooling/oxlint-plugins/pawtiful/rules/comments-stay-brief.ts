import type { OxlintRule } from "../shared/oxlint.ts";

const license =
  /^\s*\*?\s*(?:@(?:license|preserve|copyright)|copyright\b|SPDX-License-Identifier:)/im;
const directive =
  /^\s*\*?\s*(?:@(?:ts-|effect-)|(?:oxlint|eslint|prettier|biome|traits)-|\/\s*<reference\b)/i;

export const commentsStayBriefRule = {
  meta: {
    type: "layout",
    docs: {
      description: "Limit explanatory comments to one line and JSDoc to three.",
    },
    messages: {
      comment: "Keep an inline comment on one line.",
      jsdoc: "Keep JSDoc within three lines, including delimiters.",
    },
  },
  create(context) {
    return {
      Program() {
        const { sourceCode } = context;
        let previousLine = -1;
        let reported = false;
        for (const comment of sourceCode.getAllComments()) {
          if (
            comment.type === "Shebang" ||
            license.test(comment.value) ||
            directive.test(comment.value)
          )
            continue;
          const { start, end } = comment.loc;
          if (comment.type === "Line") {
            const standalone = !sourceCode.lines[start.line - 1]
              ?.slice(0, start.column)
              .trim();
            if (standalone && start.line === previousLine + 1) {
              if (!reported)
                context.report({ loc: comment.loc, messageId: "comment" });
              reported = true;
            } else {
              reported = false;
            }
            previousLine = standalone ? start.line : -1;
            continue;
          }
          const jsdoc = comment.value.startsWith("*");
          if (end.line - start.line >= (jsdoc ? 3 : 1)) {
            context.report({
              loc: comment.loc,
              messageId: jsdoc ? "jsdoc" : "comment",
            });
          }
        }
      },
    };
  },
} satisfies OxlintRule;
