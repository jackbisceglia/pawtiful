import { DisplayNameFromString } from "@pawtiful/core/modules/users/contract/schema";
import { String } from "effect";

import { RuleFromSchema } from "./from-schema.js";

export const NameRules = {
  required: "Enter a username.",
  isEmpty: (name: string) => String.isEmpty(String.trim(name)),
  rules: [RuleFromSchema(DisplayNameFromString)],
};
