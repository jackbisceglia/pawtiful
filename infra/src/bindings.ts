import type * as Cloudflare from "@alchemy.run/cloudflare";
import { Effect } from "effect";

import { bindApiService, bindApiUrl } from "./api.js";
import { bindWebUrl } from "./web.js";

type Workers = {
  readonly api: Cloudflare.Worker;
  readonly web: Cloudflare.Worker;
};

export const defineApiBindings = Effect.fn("defineApiBindings")(function* ({
  api,
  web,
}: Workers) {
  yield* bindApiUrl(api, api);
  yield* bindWebUrl(api, web);
});

export const defineWebBindings = Effect.fn("defineWebBindings")(function* ({
  api,
  web,
}: Workers) {
  yield* bindWebUrl(web, web);
  yield* bindApiUrl(web, api);
  yield* bindApiService(web, api);
});
