import { Api } from "@pawtiful/core/modules/api/contract";
import { Guest, GuestId } from "@pawtiful/core/modules/guests/contract/schema";
import { Match, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, UiHttpApi, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { AlertDialog, Menu } from "effect/ui/kit";

import { ApiClient } from "../../lib/api/service.js";
import { ActiveGuestsQuery } from "../../lib/guests/active.query.js";
import { ScheduleQuery } from "../../lib/visits/schedule.query.js";
import { UpcomingVisitsQuery } from "../../lib/visits/upcoming.query.js";
import { ariaBusy } from "../../ui/aria.js";
import { Button, buttonClass } from "../../ui/Button.js";
import { Feedback } from "../../ui/Feedback.js";
import { Icon } from "../../ui/Icon.js";

const CONFIRM_ID = "archive-dog";

class ArchiveGuest extends UiHttpApi.CommandService<ArchiveGuest>()("guests/Archive", {
  api: Api,
  client: ApiClient,
  group: "guests",
  endpoint: "archive",
  invalidates: () => [ActiveGuestsQuery, ScheduleQuery, UpcomingVisitsQuery],
}) {}

const errorMessage = Match.type<typeof ArchiveGuest.error.Type>().pipe(
  Match.tag("Unauthorized", () => "Sign in again to archive your dog."),
  Match.tag("GuestNotFound", () => "This dog was removed. Please refresh the page."),
  Match.tag("HttpApiClientError", () => "We couldn’t archive your dog. Please try again."),
  Match.exhaustive,
);

const Message = UiSchema.TaggedEnum({
  GuestChanged: {},
  MenuOpened: {},
  MenuClosed: {},
  ArchivePressed: {},
  ConfirmClosed: {},
  ArchiveConfirmed: {},
  ArchiveSucceeded: { guestId: GuestId },
  ArchiveFailed: { guestId: GuestId, error: ArchiveGuest.error },
});

const GuestMenuEvents = UiSchema.TaggedEnum({ GuestArchived: {} });

const idle = { menuOpen: false, confirming: false, submission: AsyncResult.initial() };

/** A menu that archives one of the User's Guests, after asking. */
export const GuestMenu = Html.component({
  name: "GuestMenu",
  props: Schema.Struct({ guest: Guest, disabled: Schema.Boolean }),
  model: Schema.Struct({
    menuOpen: Schema.Boolean,
    confirming: Schema.Boolean,
    submission: AsyncResult.Schema({ success: Schema.Void, error: ArchiveGuest.error }),
  }),
  message: Message,
  events: GuestMenuEvents,
  restore: false,
}).make({
  init: () => idle,
  onPropsChange: (props, previous) => (props.guest.id === previous.guest.id ? undefined : Message.GuestChanged()),
  update: {
    GuestChanged: () => idle,
    MenuOpened: ($) => $.evolve({ menuOpen: () => true }),
    MenuClosed: ($) => $.evolve({ menuOpen: () => false }),
    ArchivePressed: ($) => ($.model.submission.waiting ? $.model : { ...idle, confirming: true }),
    ConfirmClosed: ($) => $.evolve({ confirming: () => false }),
    ArchiveConfirmed: ($) => {
      const { id: guestId } = $.props.guest;

      return $.model.submission.waiting
        ? $.model
        : $.evolve({ submission: () => AsyncResult.initial(true) }).run(
            ArchiveGuest.make({ params: { guestId } }).pipe(
              Command.match({
                onSuccess: () => Message.ArchiveSucceeded({ guestId }),
                onFailure: (error) => Message.ArchiveFailed({ guestId, error }),
              }),
              Command.afterRefetch("10 seconds"),
            ),
          );
    },
    // The sheet may show another Guest by the time an answer arrives.
    ArchiveSucceeded: ($, { guestId }) =>
      guestId === $.props.guest.id
        ? $.set({ ...idle, submission: AsyncResult.success(undefined) }).emit(GuestMenuEvents.GuestArchived())
        : $.model,
    ArchiveFailed: ($, { guestId, error }) =>
      guestId === $.props.guest.id ? $.evolve({ submission: () => AsyncResult.fail(error) }) : $.model,
  },
  view: (h, { menuOpen, confirming, submission }) =>
    AlertDialog(h, {
      props: { id: CONFIRM_ID, open: confirming, forceRenderBackdrop: true },
      onEmit: {
        RequestedOpen: () => undefined,
        RequestedClose: () => Message.ConfirmClosed(),
        Settled: () => undefined,
      },
      view: (dialog) =>
        h.div.style({ display: "contents" }).children(
          Menu(h, {
            props: { open: menuOpen, items: [{ value: "archive", label: "Archive dog" }], align: "end", sideOffset: 4 },
            onEmit: {
              RequestedOpen: () => Message.MenuOpened(),
              RequestedClose: () => Message.MenuClosed(),
              Picked: () => Message.ArchivePressed(),
              Highlighted: () => undefined,
              RequestedQuery: () => undefined,
              Settled: () => undefined,
            },
            view: (menu) =>
              h.div.class("guest-menu").children(
                menu.trigger({
                  element: h.button.class(buttonClass({ variant: "ghost" }), "btn--icon").attrs({
                    "aria-label": "More",
                    "aria-busy": ariaBusy(submission.waiting),
                    "data-final-focus": CONFIRM_ID,
                  }),
                  disabled: h.props.disabled || submission.waiting,
                }).children(Icon(h, "more"), h.span.class("spinner")),
                menu.positioner(h.div.class("menu-positioner")).children(
                  menu.popup(h.div.class("menu")).children(
                    menu.item({ element: h.div.class("menu__item guest-menu__archive"), value: "archive" }).children("Archive dog"),
                  ),
                ),
              ),
          }),
          dialog.portal(h.div)?.children(
            dialog.backdrop(h.div.class("sheet-scrim")),
            dialog.popup(h.div.class("sheet guest-confirm")).children(
              dialog.title(h.h2.class("sheet__title")).children(`Archive ${h.props.guest.name}?`),
              dialog
                .description(h.p.class("sheet__description"))
                .children("This takes your dog off upcoming visits, and cancels any visit with no other dogs. You can’t undo this."),
              h.div.class("guest-confirm__message").children(
                AsyncResult.builder(submission)
                  .onError((error) => Feedback(h, errorMessage(error)))
                  .orNull(),
              ),
              h.div.class("guest-confirm__actions").children(
                dialog.initialFocus(
                  Button(h, {
                    size: "lg",
                    block: true,
                    label: "Cancel",
                    disabled: submission.waiting,
                    onPress: Message.ConfirmClosed(),
                  }),
                ),
                Button(h, {
                  variant: "danger",
                  size: "lg",
                  block: true,
                  label: "Archive dog",
                  // Stays through the exit, so the label doesn't come back as the dialog leaves.
                  loading: submission.waiting || AsyncResult.isSuccess(submission),
                  onPress: Message.ArchiveConfirmed(),
                }),
              ),
            ),
          ),
        ),
    }),
}).pipe(Component.provide(ArchiveGuest.layer));
