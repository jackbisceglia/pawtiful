import "./palettes.css";
import "./storybook.css";

import { Effect, Schema } from "effect";
import { Command, Head, Router } from "effect/ui";
import { Html, HtmlHead, HtmlSubscription } from "effect/ui/html";

import { AppRoute, StorybookRoute } from "../routes.js";
import { Button } from "../ui/Button.js";
import { Icon } from "../ui/Icon.js";
import { Lockup } from "../ui/Mark.js";
import { type H, initialModel, Message, Model } from "./model.js";
import { cyclePalette, defaultPalette, type PaletteId, paletteOf, palettes } from "./palettes.js";
import { defaultStory, entryOf, groups } from "./registry.js";
import { avatarStory } from "./stories/avatar.js";
import { badgeStory } from "./stories/badge.js";
import { buttonStory } from "./stories/button.js";
import { cardStory } from "./stories/card.js";
import { overviewStory } from "./stories/overview.js";
import { tokensStory } from "./stories/tokens.js";
import { typographyStory } from "./stories/typography.js";

/* Dev-only component workbench at /storybook (see App.ts for the gate).
 * Theme and palette live in the URL (?theme=dark&palette=ink), so a view
 * can be shared; they're applied to <html> through the component's head. */

const storyOf = (route: StorybookRoute) =>
  route._tag === "Storybook" ? route.params.story : defaultStory;
const themeOf = (route: StorybookRoute) => route.search.theme ?? "light";

const FakeSave = Command.make("FakeSave", {}, () =>
  Effect.sleep("1200 millis").pipe(Effect.as(Message.FinishedSaving())),
);

const story = (h: H, model: Model, route: StorybookRoute, href: (story: string) => string) => {
  const palette = paletteOf(route.search.palette);
  switch (storyOf(route)) {
    case "overview":
      return overviewStory(h, href);
    case "tokens":
      return tokensStory(h, palette);
    case "typography":
      return typographyStory(h);
    case "button":
      return buttonStory(h, model);
    case "badge":
      return badgeStory(h, model);
    case "avatar":
      return avatarStory(h, model);
    case "card":
      return cardStory(h);
    default: {
      const entry = entryOf(storyOf(route));
      return [
        h.header.class("docs-hero").children(
          h.p.class("eyebrow").children(entry === undefined ? "Not found" : "Not ported yet"),
          h.h1.class("h1").children(entry?.label ?? storyOf(route)),
          h.p
            .class("lead")
            .children(
              entry === undefined
                ? "No story by that name."
                : `See tools/design-system/${entry.id}.html for the spec until this one is ported.`,
            ),
        ),
      ];
    }
  }
};

export const Storybook = Html.component({
  name: "Storybook",
  props: Schema.Struct({ route: StorybookRoute }),
  model: Model,
  message: Message,
}).make({
  init: () => initialModel,
  update: {
    ToggledTheme: ($) =>
      $.run(
        Router.patchSearch(AppRoute, $.props.route, {
          theme: themeOf($.props.route) === "dark" ? undefined : "dark",
        }).pipe(Command.asNoop),
      ),
    PickedPalette: ($, { palette }) => {
      const next = paletteOf(palette);
      return $.run(
        Router.patchSearch(AppRoute, $.props.route, {
          palette: next === defaultPalette ? undefined : next,
        }).pipe(Command.asNoop),
      );
    },
    CycledPalette: ($, { step }) => {
      const next = cyclePalette(paletteOf($.props.route.search.palette), step);
      return $.run(
        Router.patchSearch(AppRoute, $.props.route, {
          palette: next === defaultPalette ? undefined : next,
        }).pipe(Command.asNoop),
      );
    },
    ToggledJoin: ($) => $.evolve({ going: (going) => !going }),
    PressedSave: ($) =>
      $.model.saving ? $.model : $.evolve({ saving: true }).run(FakeSave.make()),
    FinishedSaving: ($) => $.evolve({ saving: false }),
    ToggledBringing: ($, { guest }) =>
      $.evolve({
        bringing: (bringing) =>
          bringing.includes(guest)
            ? bringing.filter((id) => id !== guest)
            : [...bringing, guest],
      }),
    ToggledStackGuest: ($) => $.evolve({ williamJoined: (joined) => !joined }),
  },
  subscriptions: () => [
    // [ and ] step through palettes, for quick side-by-side judging
    HtmlSubscription.shortcuts([
      { key: "[", message: Message.CycledPalette({ step: -1 }) },
      { key: "]", message: Message.CycledPalette({ step: 1 }) },
    ]),
  ],
  head: ($) => {
    const entry = entryOf(storyOf($.props.route));
    const palette: PaletteId = paletteOf($.props.route.search.palette);
    return [
      Head.title(`${entry?.label ?? "Storybook"} · Pawtiful storybook`),
      HtmlHead.htmlData("data-theme", themeOf($.props.route)),
      HtmlHead.htmlData("data-palette", palette),
    ];
  },
  view: (h, model) => {
    const route = h.props.route;
    const current = storyOf(route);
    const theme = themeOf(route);
    const palette = paletteOf(route.search.palette);
    const href = (story: string) =>
      AppRoute.Storybook.href({ params: { story }, search: route.search });
    return h.div.class("docs").children(
      h.nav
        .class("docs-nav")
        .attr("aria-label", "Storybook")
        .children(
          h.div.class("docs-nav__bar").children(
            h.a
              .class("docs-nav__home")
              .attrs({ href: href(defaultStory), "aria-label": "Storybook overview" })
              .children(Lockup(h)),
            h.span.class("docs-nav__spacer"),
            Button(h, {
              variant: "ghost",
              size: "sm",
              icon: theme === "dark" ? "sun" : "moon",
              ariaLabel: theme === "dark" ? "Switch to light mode" : "Switch to dark mode",
              onPress: Message.ToggledTheme(),
            }),
            h.label.class("docs-nav__palette").children(
              h.span.class("sr-only").children("Palette"),
              h.select
                .class("docs-select")
                .value(palette)
                .on("change", ({ value }) => Message.PickedPalette({ palette: value }))
                .children(
                  palettes.map((p) =>
                    h.option
                      .key(p.id)
                      .attr("value", p.id)
                      .children(`${p.label} + ${p.accent}`),
                  ),
                ),
              Icon(h, "chevron-down"),
            ),
          ),
          h.ul.class("docs-nav__list").children(
            groups.flatMap((group) => [
              h.li.class("eyebrow docs-nav__group").key(`group:${group.group}`).children(group.group),
              ...group.entries.map((entry) =>
                h.li.key(entry.id).children(
                  entry.soon === true
                    ? h.span
                        .class("docs-nav__link docs-nav__link--soon")
                        .children(Icon(h, entry.icon), entry.label, h.span.class("caption").children("soon"))
                    : h.a
                        .class("docs-nav__link")
                        .attrs({
                          href: href(entry.id),
                          "aria-current": entry.id === current ? "page" : undefined,
                        })
                        .children(Icon(h, entry.icon), entry.label),
                ),
              ),
            ]),
          ),
        ),
      h.main.class("docs-main").children(h.div.children(...story(h, model, route, href))),
    );
  },
});
