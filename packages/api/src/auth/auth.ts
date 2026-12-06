import * as Cloudflare from "@alchemy.run/cloudflare";
import { ApiUrl } from "@pawtiful/core/lib/config/api";
import { WebUrl } from "@pawtiful/core/lib/config/web";
import { Id } from "@pawtiful/core/lib/id/service";
import { makeExecutionMemo } from "alchemy/Runtime/ExecutionMemo";
import type { RuntimeContext } from "alchemy/RuntimeContext";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { drizzle } from "drizzle-orm/node-postgres";
import { Context, Effect, Layer, Redacted, Schema } from "effect";
import type { Headers } from "effect/http/Headers";
import { Pool } from "pg";

import { AuthConfig } from "./config.js";

const createAuthPool = (connectionString: string) =>
  Effect.acquireRelease(
    Effect.sync(() => new Pool({ connectionString, max: 1 })),
    (pool) => Effect.promise(() => pool.end()),
  );

export class AuthRequestError extends Schema.TaggedError<
  AuthRequestError,
  { readonly brand: unique symbol }
>()("AuthRequestError", { cause: Schema.Defect() }) {}

export const makeAuthInstance = Effect.fn("Auth.makeInstance")(function* (
  connectionString: string,
) {
  const config = yield* AuthConfig;
  const apiUrl = new URL(yield* ApiUrl);
  const webUrl = new URL("/", yield* WebUrl);
  const pool = yield* createAuthPool(connectionString);
  const id = yield* Id;
  const runSync = Effect.runSyncWith(yield* Effect.context<Id>());

  const client = betterAuth({
    appName: "pawtiful",
    basePath: "/api/auth",
    baseURL: apiUrl.origin,
    secret: Redacted.value(config.secret),
    trustedOrigins: [apiUrl.origin, webUrl.origin],
    emailAndPassword: {
      enabled: true,
    },
    database: drizzleAdapter(drizzle({ client: pool }), {
      provider: "pg",
      transaction: true,
    }),
    advanced: {
      disableOriginCheck: false,
      useSecureCookies: apiUrl.protocol === "https:",
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
      database: {
        generateId: () => runSync(id.generate),
      },
    },
  });

  const use = <A>(f: (authClient: typeof client) => PromiseLike<A>) =>
    Effect.tryPromise({
      try: () => f(client),
      catch: (cause) => new AuthRequestError({ cause }),
    });

  const getSession = Effect.fn("Auth.getSession")((headers: Headers) =>
    use((authClient) => authClient.api.getSession({ headers })),
  );

  return { use, client, getSession };
});

type AuthInstance = Effect.Success<ReturnType<typeof makeAuthInstance>>;

/**
 * Execution-scoped Auth service.
 *
 * Defers Hyperdrive credential resolution and Better Auth / pg Pool creation
 * until the first auth operation in a Worker invocation via `makeExecutionMemo`,
 * reusing that instance within the execution and closing its one-connection
 * pool when the execution scope exits.
 *
 * @effect-expect-leaking RuntimeContext
 */
export class Auth extends Context.Service<
  Auth,
  {
    readonly use: <A>(
      f: (client: AuthInstance["client"]) => PromiseLike<A>,
    ) => Effect.Effect<A, AuthRequestError, RuntimeContext>;
    readonly getSession: (
      headers: Headers,
    ) => Effect.Effect<
      Effect.Success<ReturnType<AuthInstance["getSession"]>>,
      AuthRequestError,
      RuntimeContext
    >;
  }
>()("@pawtiful/api/Auth") {
  static make = Effect.fn("Auth.make")(function* (
    connectionString: Cloudflare.Hyperdrive.ConnectClient["connectionString"],
  ) {
    const id = yield* Id;
    const acquire = yield* makeExecutionMemo(
      connectionString.pipe(
        Effect.flatMap((connection) =>
          makeAuthInstance(Redacted.value(connection)),
        ),
        Effect.provideService(Id, id),
        Effect.orDie,
      ),
    );

    return Auth.of({
      use: (f) => Effect.flatMap(acquire, (auth) => auth.use(f)),
      getSession: (headers) =>
        Effect.flatMap(acquire, (auth) => auth.getSession(headers)),
    });
  });
}

export function createAuthLayerFromHyperdriveResource(
  client: Pick<Cloudflare.Hyperdrive.ConnectClient, "connectionString">,
) {
  return Layer.effect(Auth, Auth.make(client.connectionString));
}
