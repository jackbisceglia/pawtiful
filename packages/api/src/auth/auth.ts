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
import { constraints as passwordConstraints } from "@pawtiful/core/modules/auth/contract/password";
import { User } from "@pawtiful/core/modules/users/contract/schema";
import { makeExecutionMemo } from "alchemy/Runtime/ExecutionMemo";
import type { RuntimeContext } from "alchemy/RuntimeContext";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { customSession } from "better-auth/plugins/custom-session";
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

type AuthResult<A> = {
  readonly headers: globalThis.Headers;
  readonly response: A;
};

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
    plugins: [
      customSession(({ user, session }) =>
        Promise.resolve({
          session,
          user: { ...user, canCreateLocation: config.canCreateLocation(user) },
        }),
      ),
    ],
    trustedOrigins: [apiUrl.origin, webUrl.origin],
    rateLimit: { enabled: apiUrl.protocol === "https:" },
    disabledPaths: ["/update-user", "/delete-user"],
    emailAndPassword: {
      enabled: true,
      minPasswordLength: passwordConstraints.length.min,
      maxPasswordLength: passwordConstraints.length.max,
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

  const use = Effect.fn("Auth.use")(function* <A>(
    f: (api: typeof client.api) => PromiseLike<AuthResult<A>>,
  ) {
    const { headers, response } = yield* Effect.tryPromise({
      try: () => f(client.api),
      catch: (cause) => new AuthRequestError({ cause }),
    });

    const cookies = Cookies.fromSetCookie(headers.getSetCookie());
    if (!Cookies.isEmpty(cookies)) {
      yield* HttpEffect.appendPreResponseHandler((_request, response) =>
        Effect.succeed(HttpServerResponse.mergeCookies(response, cookies)),
      );
    }

    return response;
  });

  const getSession = Effect.fn("Auth.getSession")((headers: Headers) =>
    use((api) => api.getSession({ headers, returnHeaders: true })),
  );

  const handler = Effect.fn("Auth.handler")((request: Request) =>
    Effect.tryPromise({
      try: () => client.handler(request),
      catch: (cause) => new AuthRequestError({ cause }),
    }),
  );

  return { use, client, getSession, handler };
});

type AuthInstance = Effect.Success<ReturnType<typeof makeAuthInstance>>;

/** Provides the current Worker request’s Better Auth client and session lookup.
 * @effect-expect-leaking RuntimeContext
 */
export class Auth extends Context.Service<
  Auth,
  {
    readonly use: <A>(
      f: (api: AuthInstance["client"]["api"]) => PromiseLike<AuthResult<A>>,
    ) => Effect.Effect<
      A,
      AuthRequestError,
      RuntimeContext | HttpServerRequest.HttpServerRequest
    >;
    readonly handler: (
      request: Request,
    ) => Effect.Effect<Response, AuthRequestError, RuntimeContext>;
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
      handler: (request) =>
        Effect.flatMap(acquire, (auth) => auth.handler(request)),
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
