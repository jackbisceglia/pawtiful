import { EmailAddress } from "@pawtiful/core/modules/users/contract/schema";
import { Config, Redacted, Schema, String } from "effect";

const validPair = Schema.is(Schema.Tuple([EmailAddress, EmailAddress]));

// Temporary until Location creation has a permanent policy. Keep this on the Worker.
export const LocationCreationPolicy = Config.Redacted(
  "LOCATION_CREATOR_EMAILS",
).pipe(
  Config.withDefault(Redacted.make("")),
  Config.map((secret) => {
    const emails = Redacted.value(secret)
      .split(",")
      .map((email) => String.toLowerCase(String.trim(email)));

    const enabled = validPair(emails) && emails[0] !== emails[1];
    return (user: {
      readonly email: string;
      readonly emailVerified: boolean;
    }) =>
      enabled &&
      user.emailVerified &&
      emails.some((email) => email === user.email);
  }),
);
