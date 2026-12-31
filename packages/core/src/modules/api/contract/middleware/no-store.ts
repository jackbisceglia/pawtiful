import { HttpApiMiddleware } from "effect/http-api";

export class NoStoreMiddleware extends HttpApiMiddleware.Service<NoStoreMiddleware>()(
  "@pawtiful/core/NoStoreMiddleware",
) {}
