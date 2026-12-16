import { Api } from "@pawtiful/core/modules/api/contract";
import { Effect } from "effect";
import { HttpServerRequest, HttpServerResponse } from "effect/http";
import { HttpApiBuilder } from "effect/http-api";

import { Auth } from "../auth/auth.js";

export const AuthGroupLayer = HttpApiBuilder.group(
  Api,
  "auth",
  Effect.fn("AuthHttpApi.group")(function* (handlers) {
    const auth = yield* Auth;

    const handleAuthRequest = (name: string) =>
      Effect.fn(name)(function* (ctx: {
        readonly request: HttpServerRequest.HttpServerRequest;
      }) {
        const request = yield* HttpServerRequest.toWeb(ctx.request);
        const response = yield* auth.use((client) => client.handler(request));

        return HttpServerResponse.fromWeb(response);
      }, Effect.orDie);

    return handlers
      .handleRaw("get", handleAuthRequest("AuthHttpApi.get"))
      .handleRaw("post", handleAuthRequest("AuthHttpApi.post"));
  }),
);
