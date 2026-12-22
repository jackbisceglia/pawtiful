import { Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import type { Html } from "effect/ui/html";

import { Lockup } from "../../components/Mark.js";
import type { RequestError } from "../../lib/auth/errors.js";
import type { User } from "../../lib/auth/schema.js";
import { Routes } from "../../routes/index.js";
import { buttonClass } from "../../ui/Button.js";
import { Feedback } from "../../ui/Feedback.js";
import { Icon, type IconName } from "../../ui/Icon.js";
import { ProfileMenu } from "./ProfileMenu.js";

type TabLinkOptions = {
  readonly href: string;
  readonly label: string;
  readonly icon: IconName;
  readonly current: boolean;
};

const TabLink = <M>(h: Html.H<M>, { href, label, icon, current }: TabLinkOptions) =>
  h.a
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

type LayoutOptions<M> = {
  readonly route: Routes;
  readonly session: Option.Option<User>;
  readonly signOut: AsyncResult.AsyncResult<never, RequestError>;
  readonly onSignOut: M;
};

/** The navbar. The caller's children land in the content below it. */
export const Layout = <M>(h: Html.H<M>, { route, session, signOut, onSignOut }: LayoutOptions<M>) => {
  const home = Option.isSome(session) ? Routes.Dashboard.href() : Routes.Home.href();

  const nav = h.nav.class("account__nav").attr("aria-label", "Main");

  const parks = TabLink(h, {
    href: Routes.Locations.href(),
    label: "Parks",
    icon: "mapPin",
    current: route._tag === "Locations" || route._tag === "Location",
  });

  const links = Option.match(session, {
    onNone: () => nav.children(parks),
    onSome: () =>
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
  });

  const account = Option.match(session, {
    onNone: () => SignInLink(h),
    onSome: (user) =>
      ProfileMenu(h, {
        key: Routes.printPath(route),
        props: { user, signingOut: signOut.waiting },
        onEmit: { SignOutRequested: () => onSignOut },
      }),
  });

  const signOutError = AsyncResult.builder(signOut)
    .onError((error) => Feedback(h, error.message))
    .orNull();

  return h.div
    .class("account__content")
    .forward((content) =>
      h.div
        .class("account")
        .children(
          h.header.class("account__header").children(
            h.a.class("account__home").attr("href", home).children(Lockup(h)),
            links,
            account,
          ),
          signOutError,
          content,
        ),
    );
};
