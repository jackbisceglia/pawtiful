import type { Html } from "effect/ui/html";

import { buttonClass } from "../ui/Button.js";
import { Routes } from "./index.js";

export const NotFoundPage = <M>(h: Html.H<M>) =>
  h.main.class("not-found").children(
    h.h1.class("h1").children("Page not found"),
    h.a.class(buttonClass()).attr("href", Routes.Home.href()).children("Go to the home page"),
  );
