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
import {
  Cookies,
  HttpEffect,
  type HttpServerRequest,
  HttpServerResponse,
} from "effect/http";
import type { Headers } from "effect/http/Headers";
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

  const getSession = Effect.fn("Auth.getSession")(function* (headers: Headers) {
    const result = yield* use((authClient) =>
      authClient.api.getSession({ headers, returnHeaders: true }),
    );

    const cookies = Cookies.fromSetCookie(result.headers.getSetCookie());
    if (!Cookies.isEmpty(cookies)) {
      yield* HttpEffect.appendPreResponseHandler((_request, response) =>
        Effect.succeed(HttpServerResponse.mergeCookies(response, cookies)),
      );
    }

    return result.response;
  });

  return { use, client, getSession };
});

type AuthInstance = Effect.Success<ReturnType<typeof makeAuthInstance>>;

/** Provides the current Worker request’s Better Auth client and session lookup.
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
