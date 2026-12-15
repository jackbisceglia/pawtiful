import { Context } from "effect";
import { HttpApiError, HttpApiMiddleware } from "effect/http-api";

import type { User } from "../../users/contract/schema.js";

/** The signed-in User identified by the request’s session. */
export class CurrentUser extends Context.Service<
  CurrentUser,
  Pick<User, "id">
>()("@pawtiful/core/api/CurrentUser") {}

/** Requires a signed-in User and provides `CurrentUser`; responds 401 otherwise. */
export class Session extends HttpApiMiddleware.Service<
  Session,
  { provides: CurrentUser }
>()("@pawtiful/core/api/Session", { error: HttpApiError.Unauthorized }) {}
