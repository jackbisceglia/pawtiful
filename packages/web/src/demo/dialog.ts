import {
  type Guest,
  MAX_ACTIVE_GUESTS_PER_USER,
} from "@pawtiful/core/modules/guests/contract/schema";
import { MAX_GUESTS_PER_VISIT } from "@pawtiful/core/modules/visits/contract/schema";
import { DateTime, Equal, Redacted } from "effect";
import type { View } from "effect/ui";

import { GuestAvatar } from "../ui/Avatar.js";
import { Chip } from "../ui/Badge.js";
import { Button } from "../ui/Button.js";
import {
  Change,
  type H,
  type Message,
  type Page,
  Panel,
  show,
  submit,
} from "./model.js";
import { dayLabel, localDay, slots } from "./time.js";

const close = show(Panel.Closed());

export const guestList = (h: H, guests: readonly Guest[]) => [
  guests.length === 0 &&
    h.p.class("p muted").children("Add a dog to schedule your first visit."),
  ...guests.map((guest) =>
    h.div
      .key(guest.id)
      .class("guest-row")
      .children(
        GuestAvatar(h, guest),
        h.strong.children(guest.name),
        Button(h, {
          size: "sm",
          label: "Edit",
          onPress: show(Panel.GuestForm({ guest })),
        }),
        Button(h, {
          size: "sm",
          variant: "ghost",
          label: "Archive",
          onPress: show(Panel.Archive({ guest })),
        }),
      ),
  ),
  guests.length < MAX_ACTIVE_GUESTS_PER_USER
    ? Button(h, {
        icon: "plus",
        label: "Add a dog",
        variant: "primary",
        onPress: show(Panel.GuestForm({ guest: null })),
      })
    : h.p
        .class("p muted")
        .children(
          "You have 10 active dogs. Archive one before adding another.",
        ),
];

export const dialog = (
  h: H,
  page: Exclude<Page, { _tag: "Parks" }>,
  panel: Exclude<Panel, { _tag: "Closed" }>,
  pending: boolean,
  error: string,
) => {
  const { guests, user } = page;
  const shell = (title: string, ...contents: View.Input<Message>[]) =>
    h.dialog
      .key(panel._tag)
      .class("demo-dialog")
      .modal(true)
      .attr("aria-labelledby", "panel-title")
      .on("cancel", close)
      .children(
        h.header.children(
          h.h2.id("panel-title").class("h3").children(title),
          Button(h, {
            icon: "x",
            variant: "ghost",
            size: "sm",
            ariaLabel: "Close",
            onPress: close,
            disabled: pending,
          }),
        ),
        error !== "" &&
          h.div.class("problem").attr("role", "alert").children(error),
        h.fieldset
          .attr("disabled", pending ? "" : undefined)
          .children(...contents),
      );
  const primary = (label: string, disabled = false) =>
    Button(h, {
      label,
      variant: "primary",
      type: "submit",
      loading: pending,
      disabled,
      block: true,
    });
  const field = (
    label: string,
    name: string,
    attrs: Record<string, string | undefined>,
  ) => h.label.children(label, h.input.attrs({ name, required: "", ...attrs }));

  switch (panel._tag) {
    case "Auth": {
      const { signup } = panel;
      const title = signup ? "Sign up" : "Sign in";
      return shell(
        title,
        h.form
          .key(title)
          .on(
            "submit",
            ({ fields: { email = "", password = "", name = "" } }) =>
              submit(
                Change.Authenticate({
                  email,
                  password: Redacted.make(password),
                  name: signup ? name : null,
                }),
              ),
          )
          .children(
            field("Email", "email", { type: "email", autocomplete: "email" }),
            signup &&
              field("Display name", "name", {
                maxlength: "80",
                autocomplete: "nickname",
              }),
            field("Password", "password", {
              type: "password",
              minlength: "8",
              maxlength: "128",
              autocomplete: signup ? "new-password" : "current-password",
            }),
            signup &&
              h.span
                .class("small muted")
                .children("Use at least 8 characters."),
            primary(title),
          ),
        Button(h, {
          variant: "ghost",
          label: signup ? "Already registered? Sign in" : "New here? Sign up",
          onPress: show(Panel.Auth({ signup: !signup })),
        }),
      );
    }
    case "Guests":
      return shell("My dogs", guestList(h, guests));
    case "GuestForm": {
      const { guest } = panel;
      return shell(
        guest ? "Edit dog" : "Add a dog",
        h.form
          .on("submit", ({ fields: { name = "", photo = "" } }) =>
            submit(
              Change.SaveGuest({
                guestId: guest?.id ?? null,
                name,
                photo,
              }),
            ),
          )
          .children(
            field("Dog’s name", "name", {
              value: guest?.name,
              maxlength: "80",
              autocomplete: "off",
            }),
            field("Photo URL", "photo", {
              type: "url",
              value: guest?.photo,
              placeholder: "https://…",
            }),
            h.span
              .class("small muted")
              .children("Use a public HTTPS link to a photo."),
            primary("Save dog"),
          ),
        Button(h, {
          label: "Back to my dogs",
          variant: "ghost",
          onPress: page._tag === "Profile" ? close : show(Panel.Guests()),
        }),
      );
    }
    case "Archive":
      return shell(
        `Archive ${panel.guest.name}?`,
        h.p
          .class("p muted")
          .children(
            "This removes them from future visits and cancels any left without dogs.",
          ),
        Button(h, {
          label: "Archive dog",
          variant: "danger",
          loading: pending,
          onPress: submit(Change.ArchiveGuest({ guestId: panel.guest.id })),
        }),
      );
    case "VisitForm": {
      if (page._tag !== "Location") return;
      const { events, location, day, now } = page;
      const { startsAt, selected } = panel;
      const event = events.find((e) => Equal.equals(e.startsAt, startsAt));
      const mine = event?.visits.find((v) => v.user.id === user?.id);
      const hasArchivedDog = mine?.guests.some(
        ({ id }) => !guests.some((guest) => guest.id === id),
      );
      const label = slots(day, location.timezone).find((s) =>
        Equal.equals(s.startsAt, startsAt),
      )?.label;
      const passed = DateTime.isLessThan(startsAt, now);
      const change = mine
        ? Change.UpdateVisit({
            visitId: mine.visitId,
            payload: { guestIds: selected },
          })
        : Change.CreateVisit({
            payload: event
              ? { eventId: event.id, guestIds: selected }
              : { locationId: location.id, startsAt, guestIds: selected },
          });
      const valid =
        selected.length >= 1 && selected.length <= MAX_GUESTS_PER_VISIT;
      return shell(
        mine ? "Your visit" : event ? "Join visit" : "Schedule visit",
        h.p
          .class("p muted")
          .children(location.title, " · ", dayLabel(day), " · ", label),
        h.strong.children("Who’s coming?"),
        h.div.class("guest-chips").children(
          guests.map((guest) => {
            const pressed = selected.includes(guest.id);
            return Chip(h, {
              pressed,
              label: guest.name,
              avatar: GuestAvatar(h, { ...guest, size: "xs" }),
              onPress: show(
                Panel.VisitForm({
                  startsAt,
                  selected: pressed
                    ? selected.filter((id) => id !== guest.id)
                    : [...selected, guest.id],
                }),
              ),
            }).key(guest.id);
          }),
        ),
        hasArchivedDog &&
          h.p
            .class("small muted")
            .children(
              "This visit includes an archived dog. Save your active dogs before moving it, or cancel the visit.",
            ),
        !valid &&
          h.div
            .class("small muted")
            .children("Choose 1–10 dogs for this visit."),
        passed
          ? h.p
              .class("p muted")
              .children("This time has passed. Choose a later time.")
          : [
              Button(h, {
                variant: "primary",
                label: mine
                  ? "Save dogs"
                  : event
                    ? "Join visit"
                    : "Schedule visit",
                disabled: !valid,
                loading: pending,
                onPress: submit(change),
              }),
              mine &&
                Button(h, {
                  label: "Move visit",
                  disabled: hasArchivedDog ?? false,
                  onPress: show(
                    Panel.Move({
                      visitId: mine.visitId,
                      day,
                      original: startsAt,
                    }),
                  ),
                }),
              mine &&
                Button(h, {
                  label: "Cancel visit",
                  variant: "ghost",
                  onPress: show(Panel.Cancel({ visitId: mine.visitId })),
                }),
            ],
      );
    }
    case "Move": {
      if (page._tag !== "Location") return;
      const { location, now } = page;
      const times = slots(panel.day, location.timezone).filter(
        ({ startsAt }) =>
          !DateTime.isLessThan(startsAt, now) &&
          !Equal.equals(startsAt, panel.original),
      );
      return shell(
        "Move visit",
        h.p
          .class("p muted")
          .children(
            `Times are local to ${location.title}. Your dogs stay the same.`,
          ),
        h.form
          .on("submit", ({ fields: { time: selected } }) => {
            const time = times.find(
              ({ startsAt }) => DateTime.formatIso(startsAt) === selected,
            );
            if (!time) return;
            return submit(
              Change.UpdateVisit({
                visitId: panel.visitId,
                payload: { locationId: location.id, startsAt: time.startsAt },
              }),
            );
          })
          .children(
            h.label.children(
              "New date",
              h.input
                .attrs({
                  type: "date",
                  min: localDay(now, location.timezone),
                  required: "",
                })
                .value(panel.day)
                .on("change", ({ value }) =>
                  value.length === 10
                    ? show(Panel.Move({ ...panel, day: value }))
                    : undefined,
                ),
            ),
            h.label.children(
              "New time",
              h.select
                .key(panel.day)
                .attrs({ name: "time", required: "" })
                .children(
                  h.option.attr("value", "").children("Choose a time"),
                  times.map(({ startsAt, label }) =>
                    h.option
                      .key(DateTime.formatIso(startsAt))
                      .attr("value", DateTime.formatIso(startsAt))
                      .children(label),
                  ),
                ),
            ),
            times.length === 0 &&
              h.span
                .class("small muted")
                .children("Choose a later date for more times."),
            primary("Move visit", times.length === 0),
          ),
      );
    }
    case "Cancel":
      if (page._tag !== "Location") return;
      return shell(
        "Cancel this visit?",
        h.p
          .class("p muted")
          .children(
            `This removes your visit to ${page.location.title} on ${dayLabel(page.day)}.`,
          ),
        Button(h, {
          label: "Yes, cancel visit",
          variant: "danger",
          loading: pending,
          onPress: submit(Change.CancelVisit({ visitId: panel.visitId })),
        }),
        Button(h, { label: "Keep visit", variant: "ghost", onPress: close }),
      );
  }
};
