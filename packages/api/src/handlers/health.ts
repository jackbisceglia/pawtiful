import { Api } from "@pawtiful/core/modules/api/contract";
import { Effect } from "effect";
import { HttpApiBuilder } from "effect/http-api";

export const HealthGroupLayer = HttpApiBuilder.group(
  Api,
  "health",
  (handlers) =>
    handlers.handle(
      "get",
      Effect.fn("HealthHttpApi.get")(function* () {
        return yield* Effect.succeed({
          ok: true as const,
          service: "api" as const,
        });
      }),
    ),
);
