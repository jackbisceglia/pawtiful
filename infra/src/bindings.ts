import type * as Cloudflare from "@alchemy.run/cloudflare";
import { Effect } from "effect";

import { bindApiService, bindApiUrl } from "./api.js";
import { bindWebUrl } from "./web.js";

type Workers = {
  readonly api: Cloudflare.Worker;
  readonly web: Cloudflare.Worker;
};

export const defineApiBindings = Effect.fn(function* (input: Workers) {
  yield* bindApiUrl(input.api, input.api);
  yield* bindWebUrl(input.api, input.web);
});

export const defineWebBindings = Effect.fn(function* (input: Workers) {
  yield* bindWebUrl(input.web, input.web);
  yield* bindApiUrl(input.web, input.api);
  yield* bindApiService(input.web, input.api);
});
