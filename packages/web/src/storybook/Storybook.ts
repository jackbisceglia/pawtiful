import "./storybook.css";

import { Array, Boolean, Effect, Match, Option, Record, Schema } from "effect";
import { Command, Head, Router, type View } from "effect/ui";
import { Html, HtmlHead } from "effect/ui/html";

import { Lockup } from "../lib/brand/mark.component.js";
import { Routes } from "../routes/index.js";
import { StorybookRoutes } from "../routes/storybook.js";
import { Button } from "../ui/Button.js";
import { Icon } from "../ui/Icon.js";
import { type H, initialModel, Message, Model } from "./model.js";
import { Hero } from "./docs.js";
import { defaultStory, entryOf, Groups } from "./registry.js";
import { AvatarStory } from "./stories/avatar.js";
import { BadgeStory } from "./stories/badge.js";
import { ButtonStory } from "./stories/button.js";
import { CardStory } from "./stories/card.js";
import { InputStory } from "./stories/input.js";
import { OverviewStory } from "./stories/overview.js";
import { ParkStory } from "./stories/park.js";
import { ScheduleStory } from "./stories/schedule.js";
import { TokensStory } from "./stories/tokens.js";
import { TypographyStory } from "./stories/typography.js";

export type StorybookRoute = typeof StorybookRoute.Type;
export const StorybookRoute = Routes.subset(Record.keys(StorybookRoutes));

const storyOf = (route: StorybookRoute) =>
  StorybookRoute.match(route, {
    StorybookIndex: () => defaultStory,
    Storybook: (route) => route.params.story,
  });
const themeOf = (route: StorybookRoute) => route.search.theme ?? "light";

const FakeSave = Command.make("FakeSave", {}, () =>
  Effect.sleep("1200 millis").pipe(Effect.as(Message.FinishedSaving())),
);

type Href = (story: string) => string;

const Stories: Record<string, (h: H, model: Model, href: Href) => readonly View.Input<Message>[]> = {
  overview: (h, _, href) => OverviewStory(h, href),
  tokens: (h) => TokensStory(h),
  typography: (h) => TypographyStory(h),
  button: (h, model) => ButtonStory(h, model),
  badge: (h, model) => BadgeStory(h, model),
  avatar: (h, model) => AvatarStory(h, model),
  card: (h, model) => CardStory(h, model),
  input: (h, model) => InputStory(h, model),
  schedule: (h, model) => ScheduleStory(h, model),
  park: (h) => ParkStory(h),
};

const Unported = (h: H, id: string) =>
  Option.match(entryOf(id), {
    onNone: () => Hero(h, { eyebrow: "Not found", title: id, lead: "No story by that name." }),
    onSome: (entry) =>
      Hero(h, {
        eyebrow: "Not ported yet",
        title: entry.label,
        lead: `See tools/design-system/${entry.id}.html for the spec until this one is ported.`,
      }),
  });

const Story = (h: H, model: Model, route: StorybookRoute, href: Href) =>
  Option.match(Record.get(Stories, storyOf(route)), {
    onNone: () => [Unported(h, storyOf(route))],
    onSome: (story) => story(h, model, href),
  });

export const Storybook = Html.component({
  name: "Storybook",
  props: Schema.Struct({ route: StorybookRoute }),
  model: Model,
  message: Message,
  restore: false,
}).make({
  init: () => initialModel,
  update: {
    ToggledTheme: ($) =>
      $.run(
        Router.patchSearch(Routes, $.props.route, {
          theme: Match.value(themeOf($.props.route)).pipe(
            Match.when("light", () => "dark" as const),
            Match.when("dark", () => undefined),
            Match.exhaustive,
          ),
        }).pipe(Command.asNoop),
      ),
    ToggledJoin: ($) => $.evolve({ going: (going) => !going }),
    PressedSave: ($) =>
      Boolean.match($.model.saving, {
        onTrue: () => $.model,
        onFalse: () => $.evolve({ saving: true }).run(FakeSave.make()),
      }),
    FinishedSaving: ($) => $.evolve({ saving: false }),
    ToggledBringing: ($, { guest }) =>
      $.evolve({
        bringing: (bringing) =>
          Boolean.match(Array.contains(bringing, guest), {
            onTrue: () => Array.filter(bringing, (id) => id !== guest),
            onFalse: () => Array.append(bringing, guest),
          }),
      }),
    ToggledNewcomer: ($) => $.evolve({ newcomerJoined: (joined) => !joined }),
    TypedField: ($, { field, value }) => $.evolve({ typed: (typed) => ({ ...typed, [field]: value }) }),
  },
  head: ($) => {
    const label = Option.match(entryOf(storyOf($.props.route)), {
      onNone: () => "Storybook",
      onSome: (entry) => entry.label,
    });

    return [
      Head.title(`${label} · Pawtiful storybook`),
      HtmlHead.htmlData("data-theme", themeOf($.props.route)),
    ];
  },
  view: (h, model) => {
    const route = h.props.route;
    const current = storyOf(route);
    const theme = themeOf(route);
    const href: Href = (story) =>
      Routes.Storybook.href({ params: { story }, search: route.search });

    const themeToggle = Match.value(theme).pipe(
      Match.when("light", () => ({ icon: "moon", ariaLabel: "Switch to dark mode" }) as const),
      Match.when("dark", () => ({ icon: "sun", ariaLabel: "Switch to light mode" }) as const),
      Match.exhaustive,
    );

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
              ...themeToggle,
              onPress: Message.ToggledTheme(),
            }),
          ),
          h.ul.class("docs-nav__list").children(
            Array.flatMap(Groups, (group) => [
              h.li.class("eyebrow docs-nav__group").key(`group:${group.group}`).children(group.group),
              ...Array.map(group.entries, (entry) =>
                h.li.key(entry.id).children(
                  Boolean.match(entry.soon === true, {
                    onTrue: () =>
                      h.span
                        .class("docs-nav__link docs-nav__link--soon")
                        .children(Icon(h, entry.icon), entry.label, h.span.class("caption").children("soon")),
                    onFalse: () =>
                      h.a
                        .class("docs-nav__link")
                        .attrs({
                          href: href(entry.id),
                          "aria-current": Boolean.match(entry.id === current, {
                            onTrue: () => "page" as const,
                            onFalse: () => undefined,
                          }),
                        })
                        .children(Icon(h, entry.icon), entry.label),
                  }),
                ),
              ),
            ]),
          ),
        ),
      h.main.class("docs-main").children(h.div.children(...Story(h, model, route, href))),
    );
  },
});
