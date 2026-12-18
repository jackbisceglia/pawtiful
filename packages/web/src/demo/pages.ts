import type { PublicGuest } from "@pawtiful/core/modules/guests/contract/schema";
import type { Location } from "@pawtiful/core/modules/locations/contract/schema";
import { DateTime } from "effect";

import { AppRoute, type DemoRoute } from "../routes.js";
import { AvatarStack, initials } from "../ui/Avatar.js";
import { Button, buttonClass } from "../ui/Button.js";
import { Card } from "../ui/Card.js";
import { Icon } from "../ui/Icon.js";
import { Lockup } from "../ui/Mark.js";
import { dialog, guestList } from "./dialog.js";
import {
  Change,
  type H,
  Message,
  type Model,
  type Page,
  Panel,
  show,
  submit,
} from "./model.js";
import { dayLabel, localDay } from "./time.js";
import { calendar } from "./timeline.js";

const tabs = [
  ["Home", "home", AppRoute.Home.href()],
  ["Parks", "map-pin", AppRoute.Parks.href()],
  ["Profile", "user", AppRoute.Profile.href()],
] as const;

const tabBar = (h: H, route: DemoRoute) => {
  const current = route._tag === "Location" ? "Parks" : route._tag;
  return h.nav
    .class("tab-bar")
    .attr("aria-label", "Main")
    .children(
      tabs.map(([label, icon, href]) =>
        h.a
          .key(label)
          .attrs({
            href,
            "aria-current": label === current ? "page" : undefined,
          })
          .children(Icon(h, icon), label),
      ),
    );
};

const auth = (h: H) => [
  Button(h, {
    label: "Sign in",
    variant: "ghost",
    size: "sm",
    onPress: show(Panel.Auth({ signup: false })),
  }),
  Button(h, {
    label: "Sign up",
    variant: "primary",
    size: "sm",
    onPress: show(Panel.Auth({ signup: true })),
  }),
];

const visitLink = (
  h: H,
  now: DateTime.Utc,
  location: Location,
  startsAt: DateTime.Utc,
  guests: readonly PublicGuest[],
) => {
  const day = localDay(startsAt, location.timezone);
  const when =
    day === localDay(now, location.timezone) ? "Today" : dayLabel(day);
  const time = new Intl.DateTimeFormat("en-US", {
    timeZone: location.timezone.id,
    hour: "numeric",
    minute: "2-digit",
  }).format(DateTime.toEpochMillis(startsAt));
  const href = AppRoute.Location.href({
    params: { id: location.id },
    search: { at: startsAt },
  });
  return h.a
    .key(href)
    .class("card card--interactive demo-link")
    .attr("href", href)
    .children(
      AvatarStack(h, { guests, max: 3 }).attr("aria-hidden", "true"),
      h.div
        .class("link-copy")
        .children(
          h.strong.children(location.title),
          h.time
            .class("small")
            .attr("datetime", DateTime.formatIso(startsAt))
            .children(when, " · ", time),
          h.span
            .class("small muted")
            .children(guests.map((g) => g.name).join(", ")),
        ),
      Icon(h, "chevron-right"),
    );
};

const home = (h: H, page: Extract<Page, { _tag: "Home" }>) => {
  const { user, guests, now } = page;
  const upcoming = page.upcoming.filter(
    ({ event }) => !DateTime.isLessThan(event.startsAt, now),
  );
  const activity = page.activity
    .filter(
      ({ event }) =>
        !DateTime.isLessThan(event.startsAt, now) &&
        !event.visits.some((v) => v.user.id === user?.id),
    )
    .slice(0, 4);
  return [
    h.header.class("demo-header").children(Lockup(h), !user && auth(h)),
    h.section.class("welcome").children(
      h.h1
        .class("h1")
        .children(user ? `Hi, ${user.displayName}!` : "Ready for a walk?"),
      h.a
        .attr("href", AppRoute.Parks.href())
        .class(buttonClass({ variant: "primary" }))
        .children(Icon(h, "map-pin"), "Find a park"),
    ),
    user &&
      h.section.class("demo-list").children(
        h.h2.class("h3").children("Your visits"),
        upcoming.length === 0 &&
          h.p.class("p muted").children("No upcoming visits yet."),
        upcoming.map(({ event, guestIds }) =>
          visitLink(
            h,
            now,
            event.location,
            event.startsAt,
            guests.filter((g) => guestIds.includes(g.id)),
          ),
        ),
      ),
    h.section.class("demo-list").children(
      h.h2.class("h3").children("Around the parks"),
      activity.length === 0 &&
        h.p.class("p muted").children("No other visits in the next 24 hours."),
      activity.map(({ location, event }) =>
        visitLink(
          h,
          now,
          location,
          event.startsAt,
          event.visits.flatMap((v) => v.guests),
        ),
      ),
    ),
  ];
};

const parks = (h: H, locations: readonly Location[]) => [
  h.h1.class("h1").children("Parks"),
  locations.length === 0
    ? h.p.class("p muted").children("No parks available yet.")
    : h.select
        .class("park-picker")
        .attr("aria-label", "Choose a park")
        .on("change", ({ value }) => {
          const park = locations.find(({ id }) => id === value);
          return park && Message.PickLocation({ id: park.id });
        })
        .children(
          h.option.attr("value", "").children("Choose a park"),
          locations.map(({ id, title }) =>
            h.option.key(id).attr("value", id).children(title),
          ),
        ),
  h.section.class("demo-list").children(
    locations.map(({ id, title, city, region, zip }) =>
      h.a
        .key(id)
        .class("card card--interactive demo-link")
        .attr("href", AppRoute.Location.href({ params: { id } }))
        .children(
          h.span.class("park-icon").children(Icon(h, "tree")),
          h.div
            .class("link-copy")
            .children(
              h.strong.children(title),
              h.span.class("small muted").children(`${city}, ${region} ${zip}`),
            ),
          Icon(h, "chevron-right"),
        ),
    ),
  ),
];

const profile = (
  h: H,
  page: Extract<Page, { _tag: "Profile" }>,
  pending: boolean,
) => [
  h.h1.class("h1").children("Profile"),
  h.section.class("profile-body").children(
    page.user
      ? [
          h.div.class("account-row").children(
            h.span
              .class("avatar avatar--lg avatar--initials")
              .children(initials(page.user.displayName)),
            h.strong.children(page.user.displayName),
            Button(h, {
              label: "Sign out",
              variant: "ghost",
              size: "sm",
              disabled: pending,
              onPress: submit(Change.SignOut()),
            }),
          ),
          h.section.class("demo-list").children(
            h.h2.class("h3").children("My dogs"),
            Card(
              h,
              {},
              h.fieldset
                .class("dog-list")
                .attr("disabled", pending ? "" : undefined)
                .children(guestList(h, page.guests)),
            ),
          ),
        ]
      : Card(
          h,
          {},
          h.p
            .class("p")
            .children(
              "Sign in or create an account to add your dogs and schedule visits.",
            ),
          h.div.class("account-actions").children(auth(h)),
        ),
  ),
];

const content = (h: H, page: Page, pending: boolean) => {
  switch (page._tag) {
    case "Home":
      return home(h, page);
    case "Parks":
      return parks(h, page.locations);
    case "Profile":
      return profile(h, page, pending);
    case "Location":
      return calendar(h, page, pending);
  }
};

export const view = (h: H, model: Model, route: DemoRoute) => {
  const { page, panel, pending, error } = model;
  return h.div.class("demo").children(
    h.main
      .class("demo-content", route._tag === "Location" && "park-page")
      .children(
        error !== "" &&
          panel._tag === "Closed" &&
          h.div
            .class("problem")
            .attr("role", "alert")
            .children(
              error,
              Button(h, {
                label: "Retry",
                size: "sm",
                onPress: Message.Load({
                  day: page?._tag === "Location" ? page.day : "",
                }),
              }),
            ),
        page
          ? content(h, page, pending)
          : pending && h.p.attr("role", "status").children("Loading…"),
      ),
    tabBar(h, route),
    page &&
      page._tag !== "Parks" &&
      panel._tag !== "Closed" &&
      dialog(h, page, panel, pending, error),
  );
};
