import { NoStoreMiddleware } from "@pawtiful/core/modules/api/contract/middleware/no-store";
import { SessionMiddleware } from "@pawtiful/core/modules/api/contract/middleware/session";
import { Layer } from "effect";

import { NoStoreMiddlewareLayer } from "./no-store.js";

export const SessionMiddlewareLayer = Layer.effect(
  SessionMiddleware,
  NoStoreMiddleware,
).pipe(Layer.provide(NoStoreMiddlewareLayer));
