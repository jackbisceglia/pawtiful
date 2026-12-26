import { EmailAddressFromString } from "@pawtiful/core/modules/users/contract/schema";

import { RuleFromSchema } from "./from-schema.js";

export const EmailRules = {
  required: "Enter your email address.",
  rules: [RuleFromSchema(EmailAddressFromString)],
};
