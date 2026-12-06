import { HttpApi } from "effect/http-api";

import { HealthApi } from "./health.js";

export const Api = HttpApi.make("PawtifulApi")
  .addHttpApi(HealthApi)
  .prefix("/api");
