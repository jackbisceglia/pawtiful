import type * as Cloudflare from "@alchemy.run/cloudflare";
import { exactOptional } from "@pawtiful/core/lib/utils";
import { Effect } from "effect";

import { workerDomain } from "./domain.js";

export const workerDefaults = Effect.fnUntraced(function* ({
  port,
  subdomain,
}: {
  port: number;
  subdomain?: string;
}) {
  const domain = yield* workerDomain(subdomain);

  return {
    compatibility: { date: "2026-06-02", flags: ["nodejs_compat"] },
    dev: { port, strictPort: true },
    ...exactOptional(domain, (host) => ({ domain: host })),
  } satisfies Cloudflare.WorkerProps;
});
