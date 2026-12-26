import type { Html } from "effect/ui/html";

import type { RequestError } from "../../lib/auth/errors.js";
import { Routes } from "../../routes/index.js";
import { Button, buttonClass } from "../../ui/Button.js";
import { Feedback } from "../../ui/Feedback.js";
import { Loading } from "../../ui/Loading.js";

const Screen = <M>(h: Html.H<M>) => h.main.class("session-splash");

export const SessionSplash = <M>(h: Html.H<M>) => Screen(h).children(Loading(h, "Checking your session…"));

type SessionErrorOptions<M> = {
  readonly error: RequestError;
  readonly retrying: boolean;
  readonly onRetry: M;
};

export const SessionError = <M>(h: Html.H<M>, { error, retrying, onRetry }: SessionErrorOptions<M>) =>
  Screen(h).children(
    h.div
      .class("session-error")
      .children(
        Feedback(h, error.message),
        Button(h, { label: "Try again", loading: retrying, onPress: onRetry }),
        h.a.class(buttonClass({ variant: "ghost" })).attr("href", Routes.Home.href()).children("Go to the home page"),
      ),
  );
