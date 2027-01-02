import { Context, type Effect, type Option, Stream } from "effect";

import type { RequestError, SignInError, SignUpError } from "./errors.js";
import type { SignInCredentials, SignUpCredentials, User } from "./schema.js";

export class Auth extends Context.Service<
  Auth,
  {
    readonly getSession: () => Effect.Effect<Option.Option<User>, RequestError>;
    readonly signIn: (credentials: SignInCredentials) => Effect.Effect<User, SignInError>;
    readonly signUp: (credentials: SignUpCredentials) => Effect.Effect<User, SignUpError>;
    readonly signOut: () => Effect.Effect<void, RequestError>;
  }
>()("@pawtiful/web/Auth") {}

/** Emits when another tab completes an authentication change. */
export const AuthChanges = Context.Reference<Stream.Stream<undefined>>("@pawtiful/web/AuthChanges", {
  defaultValue: () => Stream.empty,
});
