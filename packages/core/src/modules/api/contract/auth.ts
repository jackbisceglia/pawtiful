import { HttpApiEndpoint, HttpApiGroup } from "effect/http-api";

/** Better Auth routes, forwarded verbatim with cookies, bodies and response headers. */
export const AuthGroup = HttpApiGroup.make("auth").add(
  HttpApiEndpoint.get("get", "/auth/*"),
  HttpApiEndpoint.post("post", "/auth/*"),
);
