import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup } from "effect/http-api";

export const HealthResponse = Schema.Struct({
  ok: Schema.Literal(true),
  service: Schema.Literal("api"),
});

export const HealthGroup = HttpApiGroup.make("health").add(
  HttpApiEndpoint.get("get", "/health", { success: HealthResponse }),
);
