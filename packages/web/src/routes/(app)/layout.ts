import type { Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import type { Html } from "effect/ui/html";

import { Navbar } from "../../features/layout/navbar.component.js";
import type { RequestError } from "../../lib/auth/errors.js";
import type { User } from "../../lib/auth/schema.js";
import { Feedback } from "../../ui/Feedback.js";
import type { Routes } from "../index.js";

type LayoutOptions<M> = {
  readonly route: Routes;
  readonly session: Option.Option<User>;
  readonly signOut: AsyncResult.AsyncResult<never, RequestError>;
  readonly onSignOut: M;
};

/** What every app page sits in. The caller's children land in the content below the navbar. */
export const Layout = <M>(h: Html.H<M>, { route, session, signOut, onSignOut }: LayoutOptions<M>) => {
  const signOutError = AsyncResult.builder(signOut)
    .onError((error) => Feedback(h, error.message))
    .orNull();

  return h.div
    .class("account__content")
    .forward((content) =>
      h.div
        .class("account")
        .children(
          Navbar(h, { route, session, signingOut: signOut.waiting, onSignOut }),
          signOutError,
          content,
        ),
    );
};
