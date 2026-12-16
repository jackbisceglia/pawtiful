import type * as Cloudflare from "@alchemy.run/cloudflare";
import { exactOptional } from "@pawtiful/core/lib/utils";
import { Effect } from "effect";

import { managedServiceDomain, type Service } from "./domain.js";

const SERVICE_DEV_PORTS: Record<Service, number> = {
  api: 8080,
  web: 4320,
};

export const serviceWorkerDefaults = Effect.fnUntraced(function* (
  service: Service,
) {
  const domain = yield* managedServiceDomain(service);

  return {
    compatibility: { date: "2026-06-02", flags: ["nodejs_compat"] },
    dev: { port: SERVICE_DEV_PORTS[service], strictPort: true },
    ...exactOptional(domain, (domain) => ({ domain })),
  } satisfies Pick<Cloudflare.WorkerProps, "compatibility" | "dev" | "domain">;
});
