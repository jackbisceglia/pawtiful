import { Context } from "effect";
import { HttpApiError, HttpApiMiddleware } from "effect/http-api";

import type { UserId } from "../../../users/contract/schema.js";

export class AuthenticatedSession extends Context.Service<
  AuthenticatedSession,
  { readonly userId: UserId }
>()("@pawtiful/core/AuthenticatedSession") {}

export class SessionMiddleware extends HttpApiMiddleware.Service<
  SessionMiddleware,
  { provides: AuthenticatedSession }
>()("@pawtiful/core/SessionMiddleware", { error: HttpApiError.Unauthorized }) {}
