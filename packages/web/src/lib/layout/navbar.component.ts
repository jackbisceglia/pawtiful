import { Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import type { Html } from "effect/ui/html";

import { Routes } from "../../routes/index.js";
import { Button, buttonClass } from "../../ui/Button.js";
import { Icon, type IconName } from "../../ui/Icon.js";
import { Lockup } from "../../ui/Mark.js";
import type { SessionResult } from "../auth/session.query.js";
import { ProfileMenu } from "./profile-menu.component.js";

type TabLinkOptions = {
  readonly href: string;
  readonly label: string;
  readonly icon: IconName;
  readonly current: boolean;
};

const TabLink = <M>(h: Html.H<M>, { href, label, icon, current }: TabLinkOptions) =>
  h.a
    .key(href)
    .class("account__tab")
    .attrs({ href, "aria-current": current ? "page" : undefined })
    .children(Icon(h, icon), h.span.class("account__tab-label").children(label));

const SignInLink = <M>(h: Html.H<M>) =>
  h.a
    .class("account__sign-in btn--sky", buttonClass({ variant: "secondary" }))
    .attrs({
      href: Routes.SignIn.href(),
      "aria-haspopup": "dialog",
      "data-final-focus": "auth-dialog",
    })
    .children("Sign in");

type NavbarOptions<M> = {
  readonly route: Routes;
  readonly session: SessionResult;
  readonly signingOut: boolean;
  readonly onSignOut: M;
  readonly onRetry: M;
};

export const Navbar = <M>(h: Html.H<M>, { route, session, signingOut, onSignOut, onRetry }: NavbarOptions<M>) => {
  const header = h.header.class("account__header");
  const home = (href: string) => h.a.class("account__home").attr("href", href).children(Lockup(h));
  const nav = h.nav.class("account__nav").attr("aria-label", "Main");
  const parks = TabLink(h, {
    href: Routes.Locations.href(),
    label: "Parks",
    icon: "mapPin",
    current: route._tag === "Locations" || route._tag === "Location",
  });

  return Option.match(Option.flatten(AsyncResult.value(session)), {
    onNone: () => {
      const account = AsyncResult.builder(session)
        .onSuccess(() => SignInLink(h))
        .onError((error, { waiting }) => [
          h.span.class("sr-only").attr("role", "alert").children(error.message),
          Button(h, { label: "Retry session", loading: waiting, onPress: onRetry }).class("account__sign-in btn--sky"),
        ])
        .orNull();

      return header.children(home(Routes.Home.href()), nav.children(parks), account);
    },
    onSome: (user) =>
      header.children(
        home(Routes.Dashboard.href()),
        nav.class("account__nav--bar").children(
          TabLink(h, {
            href: Routes.Dashboard.href(),
            label: "Home",
            icon: "home",
            current: route._tag === "Dashboard",
          }),
          parks,
          TabLink(h, {
            href: Routes.Profile.href(),
            label: "Profile",
            icon: "paw",
            current: route._tag === "Profile",
          }).class("account__tab--phone"),
        ),
        ProfileMenu(h, {
          key: Routes.printPath(route),
          props: { user, signingOut },
          onEmit: { SignOutRequested: () => onSignOut },
        }),
      ),
  });
};
