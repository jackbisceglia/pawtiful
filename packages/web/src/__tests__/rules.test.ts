import { Array, pipe, Record, Redacted } from "effect";
import { Validation } from "effect/ui";
import { expect, it } from "vitest";

import { EmailRules } from "../lib/rules/email.js";
import { NameRules } from "../lib/rules/name.js";
import { NewPasswordRules, PasswordRules } from "../lib/rules/password.js";

const Fields = Validation.make({
  name: NameRules,
  email: EmailRules,
  password: PasswordRules,
  newPassword: NewPasswordRules,
});

const valid = {
  name: "Robin",
  email: "robin@example.com",
  password: Redacted.make("test-password"),
  newPassword: Redacted.make("test-password"),
};

const errors = (values: Partial<typeof valid>) => {
  const { fields } = Fields.validate(Fields.submit(Fields.init({ ...valid, ...values })));

  return pipe(
    Record.values(fields),
    Array.filter((field) => field._tag === "Invalid"),
    Array.flatMap((field) => field.errors),
  );
};

it.each([
  ["robin@example.com", []],
  ["Robin@Example.com", []],
  ["robin+dog@example.co.uk", []],
  ["robin..b@example.com", ["Email must be a valid address"]],
  ["robin@example.c", ["Email must be a valid address"]],
  [`${"a".repeat(242)}@example.com`, []],
  [`${"a".repeat(243)}@example.com`, ["Email must be at most 254 characters"]],
  ["robin@example", ["Email must be a valid address"]],
  ["robin example.com", ["Email must be a valid address"]],
  ["", ["Enter your email address."]],
])("checks the email %j", (email, expected) => {
  expect(errors({ email })).toEqual(expected);
});

it.each([
  ["Robin", []],
  [`  ${"a".repeat(80)}  `, []],
  ["a".repeat(81), ["Name must be at most 80 characters"]],
  ["  ", ["Enter a username."]],
])("checks the name %j", (name, expected) => {
  expect(errors({ name })).toEqual(expected);
});

it.each([
  [0, ["Choose a password."]],
  [7, ["Password must be at least 8 characters"]],
  [8, []],
  [128, []],
  [129, ["Password must be at most 128 characters"]],
])("checks a new password of %i characters", (length, expected) => {
  expect(errors({ newPassword: Redacted.make("a".repeat(length)) })).toEqual(expected);
});

it.each([
  [0, ["Enter your password."]],
  [7, ["Password must be at least 8 characters"]],
  [8, []],
  [128, []],
  [129, ["Password must be at most 128 characters"]],
])("checks an existing password of %i characters", (length, expected) => {
  expect(errors({ password: Redacted.make("a".repeat(length)) })).toEqual(expected);
});
