import { HttpApi } from "effect/http-api";

import { AuthGroup } from "./auth.js";
import { GuestsGroup } from "./guests.js";
import { HealthGroup } from "./health.js";
import { LocationsGroup } from "./locations.js";
import { UserGroup } from "./user.js";
import { VisitsGroup } from "./visits.js";

export * from "./auth.js";
export * from "./guests.js";
export * from "./health.js";
export * from "./locations.js";
export * from "./middleware/session.js";
export * from "./user.js";
export * from "./visits.js";

export const Api = HttpApi.make("PawtifulApi")
  .add(
    HealthGroup,
    AuthGroup,
    UserGroup,
    GuestsGroup,
    LocationsGroup,
    VisitsGroup,
  )
  .prefix("/api");
