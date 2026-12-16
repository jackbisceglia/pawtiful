import { Config } from "effect";

import { EmailAddress } from "../../modules/users/contract/schema.js";

export type EmailConfig = Config.Success<typeof EmailConfig>;
export const EmailConfig = Config.all({
  from: Config.all({
    name: Config.String("EMAIL_FROM_NAME").pipe(Config.withDefault("Pawtiful")),
    email: Config.schema(EmailAddress, "EMAIL_FROM_ADDRESS"),
  }),
});

export type ResendConfig = Config.Success<typeof ResendConfig>;
export const ResendConfig = Config.all({
  apiKey: Config.Redacted("RESEND_API_KEY"),
});
