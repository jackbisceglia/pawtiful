import { WebUrl } from "@pawtiful/core/lib/config/web";
import { Effect, flow } from "effect";

import { ViteConfigProviderLayer } from "../config/ViteProvider.js";

/** Builds the full address of a page, for links that leave the app. */
export const absoluteUrl = flow(
  Effect.fnUntraced(function* (href: string) {
    const webUrl = yield* WebUrl;

    return new URL(href, webUrl);
  }, Effect.provide(ViteConfigProviderLayer)),
  Effect.runSync,
);
