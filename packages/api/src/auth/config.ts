import { Config } from "effect";

export const AuthConfig = Config.all({
  secret: Config.Redacted("AUTH_SECRET"),
});
