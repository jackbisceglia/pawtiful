import { HttpApi } from "effect/http-api";

import { PingApi } from "./ping.js";

export const Api = HttpApi.make("PawtifulApi")
  .addHttpApi(PingApi)
  .prefix("/api");
