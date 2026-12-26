import type { Html } from "effect/ui/html";
import { Dialog } from "effect/ui/kit";

import { Routes } from "../../routes/index.js";
import { Button } from "../../ui/Button.js";
import { Card } from "../../ui/Card.js";
import { SignInForm } from "./sign-in.component.js";
import { SignUpForm } from "./sign-up.component.js";

export const AuthRoute = Routes.subset(["SignIn", "SignUp"]);

type AuthDialogOptions<M> = {
  readonly route: typeof AuthRoute.Type;
  readonly onClose: M;
};

export const AuthDialog = <M>(h: Html.H<M>, { route, onClose }: AuthDialogOptions<M>) => {
  const title = AuthRoute.match(route, { SignIn: () => "Sign in", SignUp: () => "Sign up" });

  const form = AuthRoute.match(route, {
    SignIn: () => SignInForm(h, {}),
    SignUp: () => SignUpForm(h, {}),
  });

  const dismiss = Button(h, { variant: "ghost", size: "sm", icon: "x", ariaLabel: "Close", onPress: onClose });

  return Dialog(h, {
    props: { open: true, id: "auth-dialog", initialFocus: false },
    onEmit: {
      RequestedOpen: () => undefined,
      RequestedClose: () => onClose,
      Settled: () => undefined,
    },
    view: (dialog) => {
      const popup = dialog.popup(
        Card(
          h,
          { variant: "dialog" },
          h.h2.attr("id", "auth-title").class("h2 auth__title").children(title),
          form,
          dismiss.class("auth__close"),
        )
          .class("auth__popup")
          .attr("aria-labelledby", "auth-title"),
      );

      return (
        dialog
          .portal(h.div)
          ?.children(
            dialog.backdrop(h.div.class("auth__backdrop")),
            dialog.viewport(h.div.class("auth__viewport")).children(popup),
          ) ?? h.div
      );
    },
  });
};
