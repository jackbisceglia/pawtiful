import * as password from "@pawtiful/core/modules/auth/contract/password";
import { Redacted, Schema, SchemaTransformation } from "effect";

import { Password } from "../auth/schema.js";
import { RuleFromSchema } from "./from-schema.js";

// Checking inside Schema.Redacted would hide the message along with the password.
const fromRedacted = (schema: Schema.Codec<string>) =>
  Password.pipe(
    Schema.decodeTo(
      schema,
      SchemaTransformation.transform({
        decode: Redacted.value,
        encode: Redacted.make,
      }),
    ),
  );

export const PasswordRules = {
  value: Password,
  required: "Enter your password.",
  rules: [RuleFromSchema(fromRedacted(password.Password))],
};

export const NewPasswordRules = {
  value: Password,
  required: "Choose a password.",
  rules: [RuleFromSchema(fromRedacted(password.NewPassword))],
};
