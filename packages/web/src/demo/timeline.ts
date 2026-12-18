import { DateTime, Equal } from "effect";
import { Html } from "effect/ui/html";

import { AvatarStack } from "../ui/Avatar.js";
import { Badge } from "../ui/Badge.js";
import { Button } from "../ui/Button.js";
import { Card } from "../ui/Card.js";
import { Icon } from "../ui/Icon.js";
import { Lockup } from "../ui/Mark.js";
import { dialog } from "./dialog.js";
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
import { dayLabel, localDay, shiftDay, slots } from "./time.js";

export const slotRef = (start: DateTime.Utc) =>
  Html.ref(DateTime.formatIso(start), "li");

const timeline = (h: H, page: Page) => {
  const { day, location, user, guests, events, now } = page;
  const byTime = new Map(
    events.map((event) => [DateTime.toEpochMillis(event.startsAt), event]),
  );
  return h.ol
    .class("timeline")
    .attr("aria-label", "Visit times, every 15 minutes")
    .children(
      slots(day, location.timezone).map(({ startsAt, label }) => {
        const event = byTime.get(DateTime.toEpochMillis(startsAt));
        const mine = event?.visits.find((v) => v.user.id === user?.id);
        const past = DateTime.isLessThan(startsAt, now);
        const current = Equal.equals(startsAt, now);
        const action = mine ? "Edit" : event ? "+1" : "Schedule";
        const panel = !user
          ? Panel.Auth({ signup: false })
          : guests.length === 0 && !mine
            ? Panel.Guests()
            : Panel.VisitForm({
                startsAt,
                selected:
                  mine?.guests
                    .map((g) => g.id)
                    .filter((id) => guests.some((g) => g.id === id)) ??
                  guests.slice(0, 1).map((g) => g.id),
              });
        return h.li
          .key(DateTime.formatIso(startsAt))
          .ref(slotRef(startsAt))
          .class("slot", past && "past", current && "current")
          .children(
            h.div
              .class("slot-time tabular")
              .children(
                h.time
                  .attr("datetime", DateTime.formatIso(startsAt))
                  .children(label),
                current && Badge(h, { tone: "now", dot: "static" }, "Now"),
              ),
            h.div.class("attendees").children(
              event?.visits.map((visit) =>
                h.div
                  .key(visit.visitId)
                  .class("attendee")
                  .children(
                    AvatarStack(h, {
                      guests: visit.guests,
                      size: "sm",
                      max: 3,
                    }),
                    h.div.children(
                      h.strong.children(
                        visit.guests.map((g) => g.name).join(", "),
                      ),
                      h.div
                        .class("small muted")
                        .children(
                          visit.user.displayName,
                          visit.user.id === user?.id && " (you)",
                        ),
                    ),
                  ),
              ),
            ),
            !past &&
              Button(h, {
                size: "sm",
                icon: !event ? "plus" : mine ? "check" : undefined,
                label: event ? action : undefined,
                ariaLabel: `${action} visit at ${label}`,
                variant: mine ? "success" : event ? "pill" : "ghost",
                onPress: show(panel),
              }),
          );
      }),
    );
};

const calendar = (h: H, page: Page, pending: boolean) => {
  const { day, location, locations, events, now } = page;
  const today = day === localDay(now, location.timezone);
  const count = new Set(
    events.flatMap((e) => e.visits.flatMap((v) => v.guests.map((g) => g.id))),
  ).size;
  const nav = (step: number) =>
    Button(h, {
      size: "sm",
      variant: "ghost",
      icon: step < 0 ? "chevron-left" : "chevron-right",
      ariaLabel: step < 0 ? "Previous day" : "Next day",
      disabled: pending,
      onPress: Message.Load({ day: shiftDay(day, step) }),
    });
  return [
    h.section.class("banner").children(
      h.h1.children(
        h.label.children(
          h.span.class("sr-only").children("Choose a park"),
          h.select
            .value(location.id)
            .attr("aria-label", "Choose a park")
            .on("change", ({ value }) => Message.PickLocation({ id: value }))
            .children(
              locations.map((item) =>
                h.option
                  .key(item.id)
                  .attr("value", item.id)
                  .children(item.title),
              ),
            ),
          Icon(h, "chevron-down"),
        ),
      ),
      h.div
        .class("small")
        .children(`${location.city}, ${location.region} ${location.zip}`),
    ),
    h.div
      .class("calendar-bar")
      .children(
        nav(-1),
        h.h2.children(today && h.strong.children("Today "), dayLabel(day)),
        nav(1),
        h.span
          .class("summary small muted")
          .children(`${String(count)} ${count === 1 ? "dog" : "dogs"}`),
        Button(h, {
          label: today ? "Now" : "Today",
          size: "sm",
          variant: "secondary",
          icon: today ? "locate" : "calendar",
          disabled: pending,
          onPress: Message.Load({ day: "" }),
        }),
      ),
    Card(h, {}, timeline(h, page)),
  ];
};

export const view = (h: H, model: Model) => {
  const { page, panel, pending, error } = model;
  const user = page?.user;
  return h.main.class("demo").children(
    h.header
      .class("demo-header")
      .children(
        h.a.attr("href", "/").children(Lockup(h)),
        user
          ? [
              h.span.class("user-name small muted").children(user.displayName),
              Button(h, {
                label: "My dogs",
                icon: "paw",
                size: "sm",
                onPress: show(Panel.Guests()),
              }),
              Button(h, {
                label: "Sign out",
                variant: "ghost",
                size: "sm",
                onPress: submit(Change.SignOut()),
              }),
            ]
          : page && [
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
            ],
      ),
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
            onPress: Message.Load({ day: page?.day ?? "" }),
          }),
        ),
    page
      ? calendar(h, page, pending)
      : pending && h.p.attr("role", "status").children("Loading schedule…"),
    page && panel._tag !== "Closed" && dialog(h, page, panel, pending, error),
  );
};
