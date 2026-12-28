import { UserId } from "@pawtiful/core/modules/users/contract/schema";
import { Data, Effect, Layer, Option } from "effect";

import type { RequestError } from "../lib/auth/errors.js";
import type { SignInCredentials, SignUpCredentials, User } from "../lib/auth/schema.js";
import { Auth } from "../lib/auth/service.js";

export const robin: User = {
  id: UserId.make("0b7f3a1e-5a35-4a43-9a53-5d1f0c1f7a10"),
  name: "Robin",
  email: "robin@example.com",
};

export type AuthAction = Data.TaggedEnum<{
  GetSession: object;
  SignIn: SignInCredentials;
  SignUp: SignUpCredentials;
  SignOut: object;
}>;
export const AuthAction = Data.taggedEnum<AuthAction>();

export type AuthAnswer = Effect.Effect<Option.Option<User>, RequestError>;

export const fakeAuth = (respond: (action: AuthAction) => AuthAnswer) => {
  const answer = (action: AuthAction) => Effect.suspend(() => respond(action));

  const user = Effect.fnUntraced(function* (action: AuthAction) {
    const session = yield* answer(action);

    return yield* Option.match(session, {
      onNone: () => Effect.die("Signing in needs a session"),
      onSome: Effect.succeed,
    });
  });

  return Layer.succeed(
    Auth,
    Auth.of({
      getSession: () => answer(AuthAction.GetSession()),
      signIn: (credentials) => user(AuthAction.SignIn(credentials)),
      signUp: (credentials) => user(AuthAction.SignUp(credentials)),
      signOut: () => Effect.asVoid(answer(AuthAction.SignOut())),
    }),
  );
};
