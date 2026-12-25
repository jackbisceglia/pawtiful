import { Option } from "effect";
import type { Html } from "effect/ui/html";

import { PageHead } from "../../../features/layout/page-head.component.js";
import type { User } from "../../../lib/auth/schema.js";

export const ProfilePage = <M>(h: Html.H<M>, session: Option.Option<User>) =>
  Option.match(session, {
    onNone: () => null,
    onSome: () => h.main.class("page").attr("aria-label", "Profile").children(PageHead(h, { title: "Profile" })),
  });
