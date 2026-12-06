import { Api } from "@pawtiful/core/contracts/api";
import { Effect } from "effect";
import { HttpApiBuilder } from "effect/http-api";

export const PingGroupLayer = HttpApiBuilder.group(Api, "ping", (handlers) =>
  handlers.handle(
    "get",
    Effect.fn("PingHttpApi.get")(function* () {
      return yield* Effect.succeed({
        ok: true as const,
        service: "api" as const,
      });
    }),
  ),
);
