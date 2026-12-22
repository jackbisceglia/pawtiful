import { Option } from "effect";
import type { Html } from "effect/ui/html";

import type { User } from "../../lib/auth/schema.js";
import { Greeting } from "./Greeting.js";
import { HomeSections } from "./HomeSections.js";

export const DashboardPage = <M>(h: Html.H<M>, session: Option.Option<User>) =>
  Option.match(session, {
    onNone: () => null,
    onSome: ({ name }) => h.main.class("page dashboard").children(Greeting(h, name), HomeSections(h)),
  });
