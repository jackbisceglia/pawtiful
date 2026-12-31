import { HttpApiError, HttpApiMiddleware } from "effect/http-api";

export const sessionUserHeader = "x-pawtiful-user";

export class SessionMiddleware extends HttpApiMiddleware.Service<SessionMiddleware>()(
  "@pawtiful/core/SessionMiddleware",
  { error: HttpApiError.Unauthorized },
) {}
