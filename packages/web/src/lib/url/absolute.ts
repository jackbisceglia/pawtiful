import { WebUrl } from "@pawtiful/core/lib/config/web";
import { Effect } from "effect";

import { ViteConfigProviderLayer } from "../config/ViteProvider.js";

const webUrl = WebUrl.pipe(Effect.provide(ViteConfigProviderLayer));

/** Builds the full address of a page, for links that leave the app. */
export const absoluteUrl = (href: string) => new URL(href, Effect.runSync(webUrl));
