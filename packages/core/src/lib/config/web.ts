import { Config, Effect } from "effect";

import { buildServiceUrl, ServiceOrigin } from "../url.js";

export type WebConfig = Config.Success<typeof WebConfig>;
export const WebConfig = Config.all({
  baseUrl: Config.schema(ServiceOrigin, "VITE_WEB_URL_BASE"),
  port: Config.Port("VITE_WEB_URL_PORT").pipe(Config.option),
});

export const WebUrl = Effect.gen(function* () {
  const config = yield* WebConfig;

  return buildServiceUrl(config.baseUrl, config.port);
}).pipe(Effect.orDie);
