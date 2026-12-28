import { Config } from "effect";

import { LocationCreationPolicy } from "./location-creation.js";

export const AuthConfig = Config.all({
  canCreateLocation: LocationCreationPolicy,
  secret: Config.Redacted("AUTH_SECRET"),
});
