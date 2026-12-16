import type * as Cloudflare from "@alchemy.run/cloudflare";
import { exactOptional } from "@pawtiful/core/lib/utils";
import { Effect } from "effect";

import { workerDomain } from "./domain.js";

const workers = {
  api: { port: 8080, subdomain: "api" },
  web: { port: 4320, subdomain: undefined },
};

export const workerSettings = Effect.fnUntraced(function* (
  name: keyof typeof workers,
) {
  const { port, subdomain } = workers[name];
  const domain = yield* workerDomain(subdomain);

  return {
    compatibility: { date: "2026-06-02", flags: ["nodejs_compat"] },
    dev: { port, strictPort: true },
    ...exactOptional(domain, (host) => ({ domain: host })),
  } satisfies Cloudflare.WorkerProps;
});
