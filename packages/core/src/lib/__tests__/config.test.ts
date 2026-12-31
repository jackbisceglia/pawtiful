import { expect, it } from "@effect/vitest";
import { ConfigProvider, Effect } from "effect";

import { EmailConfig } from "../../modules/emails/contract/config.js";
import { ApiConfig, ApiUrl } from "../config/api.js";
import { WebConfig, WebUrl } from "../config/web.js";

it.effect("keeps local port overrides and normalizes trailing slashes", () =>
  Effect.gen(function* () {
    expect(yield* ApiUrl).toBe("http://localhost:8080");
    expect(yield* WebUrl).toBe("https://pawtiful.example");
  }).pipe(
    Effect.provide(
      ConfigProvider.layer(
        ConfigProvider.fromUnknown({
          VITE_API_URL_BASE: "http://localhost:3000/",
          VITE_API_URL_PORT: "8080",
          VITE_WEB_URL_BASE: "https://pawtiful.example/",
        }),
      ),
    ),
  ),
);

it.effect("rejects invalid origins before constructing a service URL", () =>
  Effect.gen(function* () {
    for (const value of [
      "file:///tmp",
      "https://user@example.org",
      "https://example.org/path",
      "https://example.org?key=value",
      "https://example.org#fragment",
      "https://localhost:99999",
    ]) {
      const provider = ConfigProvider.fromUnknown({
        VITE_API_URL_BASE: value,
        VITE_WEB_URL_BASE: value,
      });
      yield* Effect.flip(ApiConfig.parse(provider));
      yield* Effect.flip(WebConfig.parse(provider));
    }
  }),
);

it.effect("defaults missing sender names and rejects multiline values", () =>
  Effect.gen(function* () {
    const env = { EMAIL_FROM_ADDRESS: "hello@example.org" };
    const config = yield* EmailConfig.parse(ConfigProvider.fromUnknown(env));
    expect(config.from.name).toBe("Pawtiful");
    for (const name of ["   ", "A\0B", "Alice\r\nBob"]) {
      yield* Effect.flip(
        EmailConfig.parse(
          ConfigProvider.fromUnknown({
            ...env,
            EMAIL_FROM_NAME: name,
          }),
        ),
      );
    }
  }),
);
