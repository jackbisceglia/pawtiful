import * as Cloudflare from "@alchemy.run/cloudflare";
import { ApiUrl } from "@pawtiful/core/lib/config/api";
import { WebUrl } from "@pawtiful/core/lib/config/web";
import {
  authAccountsTable,
  authSessionsTable,
  authVerificationsTable,
  usersTable,
} from "@pawtiful/core/lib/database/definitions/schema";
import { Id } from "@pawtiful/core/lib/id/service";
import { User } from "@pawtiful/core/modules/users/contract/schema";
import { makeExecutionMemo } from "alchemy/Runtime/ExecutionMemo";
import type { RuntimeContext } from "alchemy/RuntimeContext";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { drizzle } from "drizzle-orm/node-postgres";
import {
  Context,
  Effect,
  Layer,
  Option,
  Redacted,
  Schema,
  String,
} from "effect";
import { Cookies, HttpServerRequest } from "effect/http";
import { Pool } from "pg";

import { AuthConfig } from "./config.js";

const CreateUser = Schema.Struct({
  email: User.fields.email,
  name: User.fields.displayName,
  image: User.fields.photo,
});

const decodeCreateUser = Schema.decodeUnknownOption(CreateUser);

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
    disabledPaths: ["/update-user", "/delete-user"],
    emailAndPassword: {
      enabled: true,
    },
    database: drizzleAdapter(drizzle({ client: pool }), {
      provider: "pg",
      transaction: true,
      schema: {
        user: usersTable,
        session: authSessionsTable,
        account: authAccountsTable,
        verification: authVerificationsTable,
      },
    }),
    databaseHooks: {
      user: {
        create: {
          before: (user) => {
            const result = decodeCreateUser({
              ...user,
              name: String.trim(user.name),
              image: user.image ?? null,
            });

            if (Option.isNone(result)) {
              throw new APIError("BAD_REQUEST", {
                message: "Invalid user profile.",
              });
            }

            return Promise.resolve({ data: result.value });
          },
        },
      },
    },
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

  const fetch = Effect.fn("Auth.fetch")((request: Request) =>
    use((instance) => instance.handler(request)),
  );

  const session = Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const { response, headers } = yield* use((instance) =>
      instance.api.getSession({
        headers: request.headers,
        returnHeaders: true,
      }),
    );

    return {
      userId: response?.user.id,
      cookies: Cookies.fromSetCookie(headers.getSetCookie()),
    };
  });

  return { fetch, session };
});

type AuthInstance = Effect.Success<ReturnType<typeof makeAuthInstance>>;

/** Provides the current Worker request’s Better Auth proxy and session lookup.
 * @effect-expect-leaking RuntimeContext
 */
export class Auth extends Context.Service<
  Auth,
  {
    readonly fetch: (
      request: Request,
    ) => Effect.Effect<Response, AuthRequestError, RuntimeContext>;
    readonly session: Effect.Effect<
      Effect.Success<AuthInstance["session"]>,
      AuthRequestError,
      RuntimeContext | HttpServerRequest.HttpServerRequest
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
      fetch: (request) =>
        Effect.flatMap(acquire, (auth) => auth.fetch(request)),
      session: Effect.flatMap(acquire, (auth) => auth.session),
    });
  });
}

export function createAuthLayerFromHyperdriveResource(
  client: Pick<Cloudflare.Hyperdrive.ConnectClient, "connectionString">,
) {
  return Layer.effect(Auth, Auth.make(client.connectionString));
}
