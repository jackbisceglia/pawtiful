import type * as Cloudflare from "@alchemy.run/cloudflare";
import { Effect } from "effect";

import { bindApiService, bindApiUrl } from "./api.js";
import { bindWebUrl } from "./web.js";

export const bindWorkers = Effect.fnUntraced(function* (
  api: Cloudflare.Worker,
  web: Cloudflare.Worker,
) {
  yield* bindApiUrl(api, api);
  yield* bindWebUrl(api, web);

  yield* bindWebUrl(web, web);
  yield* bindApiUrl(web, api);
  yield* bindApiService(web, api);
});
