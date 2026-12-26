import { Schema } from "effect";

export const constraints = {
  length: { min: 8, max: 128 },
};

export const Password = Schema.String.check(
  Schema.isMinLength(constraints.length.min, {
    message: `Password must be at least ${constraints.length.min.toString()} characters`,
  }),
  Schema.isMaxLength(constraints.length.max, {
    message: `Password must be at most ${constraints.length.max.toString()} characters`,
  }),
);

export const NewPassword = Password;
