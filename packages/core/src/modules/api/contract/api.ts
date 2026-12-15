import { HttpApi } from "effect/http-api";

import { AuthGroup } from "./auth.js";
import { GuestsGroup } from "./guests.js";
import { HealthGroup } from "./health.js";
import { LocationsGroup } from "./locations.js";
import { UserGroup } from "./user.js";
import { VisitsGroup } from "./visits.js";

/** The Pawtiful HTTP API served under `/api`, shared by the Worker and its clients. */
export const Api = HttpApi.make("PawtifulApi")
  .add(HealthGroup)
  .add(AuthGroup)
  .add(UserGroup)
  .add(GuestsGroup)
  .add(LocationsGroup)
  .add(VisitsGroup)
  .annotate(HttpApi.PayloadParseOptions, { onExcessProperty: "error" })
  .prefix("/api");
