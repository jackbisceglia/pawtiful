import { Api } from "@pawtiful/core/modules/api/contract";
import { SessionMiddleware, SessionUserHeader } from "@pawtiful/core/modules/api/contract/middleware/session";
import type { UserId } from "@pawtiful/core/modules/users/contract/schema";
import { Context, Effect, Layer, Option } from "effect";
import { HttpClientRequest } from "effect/http";
import { HttpApiClient, HttpApiMiddleware } from "effect/http-api";

export class ApiClient extends Context.Service<
  ApiClient,
  HttpApiClient.ForApi<typeof Api>
>()("@pawtiful/web/ApiClient") {}

type ScopedClientOptions = {
  readonly expectedUserId: () => Option.Option<UserId>;
  readonly onUnauthorized: () => void;
};

/** Builds an API client whose authenticated endpoints assert the expected User and report 401s. */
export const scopedApiClientLayer = ({ expectedUserId, onUnauthorized }: ScopedClientOptions) => {
  const SessionClientMiddleware = HttpApiMiddleware.layerClient(SessionMiddleware, ({ request, next }) => {
    const bound = Option.match(expectedUserId(), {
      onNone: () => request,
      onSome: (userId) => HttpClientRequest.setHeader(request, SessionUserHeader, userId),
    });

    return next(bound).pipe(
      Effect.tap((response) =>
        Effect.sync(() => {
          if (response.status === 401) onUnauthorized();
        }),
      ),
    );
  });

  return Layer.effect(ApiClient, HttpApiClient.make(Api)).pipe(Layer.provide(SessionClientMiddleware));
};
