import {
  fileBaseName,
  isContractFile,
  isImplFile,
  modulePathOf,
  pathSegments,
} from "../shared/paths.ts";

import type { Node, Rule, RuleContext } from "../shared/types.ts";

export const moduleStructureRule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Restrict core module top-level directories to contract/ and impl/, with reserved file names in their documented layers.",
    },
    messages: {
      topLevelFile:
        "`{{file}}` must live under `contract/` or `impl/`; a module may only contain those directories at its top level.",
      unexpectedDirectory:
        "Modules may only contain `contract/` and `impl/` at the top level; `{{directory}}/` is not allowed.",
      misplacedContractFile:
        "`{{file}}` must live directly in `contract/`, not `impl/` or a nested directory.",
      misplacedImplFile:
        "`{{file}}` must live directly in `impl/`, not `contract/` or a nested directory.",
    },
  },
  create(context: unknown) {
    const { filename, report } = context as RuleContext;

    return {
      Program(node: Node) {
        const modulePath = modulePathOf(filename);
        if (modulePath === null) return;

        const segments = pathSegments(modulePath.rest);
        const file = fileBaseName(modulePath.rest);

        if (segments.length === 1) {
          report({ node, messageId: "topLevelFile", data: { file } });
          return;
        }

        const directory = segments[0] ?? "";
        if (directory !== "contract" && directory !== "impl") {
          report({
            node,
            messageId: "unexpectedDirectory",
            data: { directory },
          });
          return;
        }

        if (
          isContractFile(modulePath.rest) &&
          !(directory === "contract" && segments.length === 2)
        ) {
          report({ node, messageId: "misplacedContractFile", data: { file } });
          return;
        }

        if (
          isImplFile(modulePath.rest) &&
          !(directory === "impl" && segments.length === 2)
        ) {
          report({ node, messageId: "misplacedImplFile", data: { file } });
        }
      },
    };
  },
} satisfies Rule;
