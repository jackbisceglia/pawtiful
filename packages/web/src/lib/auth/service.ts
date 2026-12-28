import { Context, type Effect, type Option } from "effect";

import type { RequestError, SignInError, SignUpError } from "./errors.js";
import type { SignInCredentials, SignUpCredentials, User } from "./schema.js";

export class Auth extends Context.Service<
  Auth,
  {
    /** Whether this browser was signed in when it last checked. Only a hint: `getSession` decides. */
    readonly wasSignedIn: Effect.Effect<boolean>;
    readonly getSession: () => Effect.Effect<Option.Option<User>, RequestError>;
    readonly signIn: (credentials: SignInCredentials) => Effect.Effect<User, SignInError>;
    readonly signUp: (credentials: SignUpCredentials) => Effect.Effect<User, SignUpError>;
    readonly signOut: () => Effect.Effect<void, RequestError>;
  }
>()("@pawtiful/web/Auth") {}
