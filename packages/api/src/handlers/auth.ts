import { Api } from "@pawtiful/core/modules/api/contract/api";
import { RuntimeContext } from "alchemy/RuntimeContext";
import { Effect } from "effect";
import { HttpServerRequest, HttpServerResponse } from "effect/http";
import { HttpApiBuilder } from "effect/http-api";

import { Auth } from "../auth/auth.js";

export const AuthGroupLayer = HttpApiBuilder.group(
  Api,
  "auth",
  Effect.fn(function* (handlers) {
    const auth = yield* Auth;

    const forward = Effect.fn("AuthHttpApi.forward")(function* ({
      request,
    }: {
      readonly request: HttpServerRequest.HttpServerRequest;
    }) {
      const webRequest = yield* HttpServerRequest.toWeb(request);
      const response = yield* auth
        .use((client) => client.handler(webRequest))
        .pipe(Effect.provide(RuntimeContext.phantom));

      return HttpServerResponse.fromWeb(response);
    }, Effect.orDie);

    return handlers.handleRaw("get", forward).handleRaw("post", forward);
  }),
);
