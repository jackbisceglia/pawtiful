import { HttpApiEndpoint, HttpApiGroup } from "effect/http-api";

export const AuthGroup = HttpApiGroup.make("auth")
  .add(HttpApiEndpoint.get("get", "/*"), HttpApiEndpoint.post("post", "/*"))
  .prefix("/auth");
