import type { CreateLocationInput, Location } from "@pawtiful/core/modules/locations/contract/schema";
import { Context, type Effect } from "effect";

import type { LocationRequestError } from "./errors.js";

export class Locations extends Context.Service<
  Locations,
  {
    readonly list: Effect.Effect<readonly Location[], LocationRequestError>;
    readonly create: (input: CreateLocationInput) => Effect.Effect<Location, LocationRequestError>;
  }
>()("@pawtiful/web/Locations") {}
