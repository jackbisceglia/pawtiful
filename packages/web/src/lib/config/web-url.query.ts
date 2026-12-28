import { WebUrl } from "@pawtiful/core/lib/config/web";
import { Effect, Schema } from "effect";
import { Query } from "effect/ui";

import { ViteConfigProviderLayer } from "./ViteProvider.js";

/** The address the app is served from, for links that leave it. */
export class WebUrlQuery extends Query.Service<WebUrlQuery>()("config/WebUrl", {
  success: Schema.String,
  staleTime: "Infinity",
  // Some builds render pages without an address.
  server: false,
}) {
  static readonly layer = this.toLayer(() => WebUrl.pipe(Effect.provide(ViteConfigProviderLayer)));
}
