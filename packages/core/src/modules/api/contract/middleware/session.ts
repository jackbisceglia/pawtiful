import { HttpApiError, HttpApiMiddleware } from "effect/http-api";

export const SessionUserHeader = "x-session-user";

export class SessionMiddleware extends HttpApiMiddleware.Service<SessionMiddleware>()(
  "@pawtiful/core/SessionMiddleware",
  { error: HttpApiError.Unauthorized },
) {}
