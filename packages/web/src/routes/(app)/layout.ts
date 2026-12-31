import { AsyncResult } from "effect/reactivity";
import type { Html } from "effect/ui/html";

import type { RequestError } from "../../lib/auth/errors.js";
import type { SessionResult } from "../../lib/auth/session.query.js";
import { Navbar } from "../../lib/layout/navbar.component.js";
import { Feedback } from "../../ui/Feedback.js";
import type { Routes } from "../index.js";

type LayoutOptions<M> = {
  readonly route: Routes;
  readonly session: SessionResult;
  readonly signOut: AsyncResult.AsyncResult<never, RequestError>;
  readonly onSignOut: M;
  readonly onRetry: M;
};

/** What every app page sits in. The caller's children land in the content below the navbar. */
export const Layout = <M>(h: Html.H<M>, { route, session, signOut, onSignOut, onRetry }: LayoutOptions<M>) => {
  const signOutError = AsyncResult.builder(signOut)
    .onError((error) => Feedback(h, error.message))
    .orNull();

  return h.div
    .class("account__content")
    .forward((content) =>
      h.div
        .class("account", AsyncResult.isInitial(session) && "account--pending")
        .children(
          h.div.class("account__bottom").attr("aria-hidden", "true"),
          Navbar(h, { route, session, signingOut: signOut.waiting, onSignOut, onRetry }),
          signOutError,
          content,
        ),
    );
};
