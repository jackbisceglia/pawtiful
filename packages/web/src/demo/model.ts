import {
  CreateVisitRequest,
  UpdateVisitRequest,
} from "@pawtiful/core/modules/api/contract/visits";
import { Guest, GuestId } from "@pawtiful/core/modules/guests/contract/schema";
import { Location } from "@pawtiful/core/modules/locations/contract/schema";
import { PublicUser } from "@pawtiful/core/modules/users/contract/schema";
import {
  EventWithVisits,
  VisitId,
} from "@pawtiful/core/modules/visits/contract/schema";
import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import type { Html } from "effect/ui/html";

export type Page = typeof Page.Type;
export const Page = Schema.Struct({
  locations: Schema.Array(Location),
  location: Location,
  day: Schema.String,
  now: Schema.DateTimeUtc,
  events: Schema.Array(EventWithVisits),
  user: Schema.NullOr(PublicUser),
  guests: Schema.Array(Guest),
});

export type Panel = typeof Panel.Type;
export const Panel = UiSchema.TaggedEnum({
  Closed: {},
  Auth: { signup: Schema.Boolean },
  Guests: {},
  GuestForm: { guest: Schema.NullOr(Guest) },
  Archive: { guest: Guest },
  VisitForm: { startsAt: Schema.DateTimeUtc, selected: Schema.Array(GuestId) },
  Move: { visitId: VisitId, day: Schema.String, original: Schema.DateTimeUtc },
  Cancel: { visitId: VisitId },
});

export type Change = typeof Change.Type;
export const Change = UiSchema.TaggedEnum({
  Authenticate: {
    email: Schema.String,
    password: Schema.Redacted(Schema.String),
    name: Schema.NullOr(Schema.String),
  },
  SignOut: {},
  SaveGuest: {
    guestId: Schema.NullOr(GuestId),
    name: Schema.String,
    photo: Schema.String,
  },
  ArchiveGuest: { guestId: GuestId },
  CreateVisit: { payload: CreateVisitRequest },
  UpdateVisit: { visitId: VisitId, payload: UpdateVisitRequest },
  CancelVisit: { visitId: VisitId },
});

export type Model = typeof Model.Type;
export const Model = Schema.Struct({
  page: Schema.NullOr(Page),
  panel: Panel,
  pending: Schema.Boolean,
  error: Schema.String,
});

export type Message = typeof Message.Type;
export const Message = UiSchema.TaggedEnum({
  Load: { day: Schema.String },
  Loaded: { page: Page, focus: Schema.NullOr(Schema.DateTimeUtc) },
  Failed: { error: Schema.String, expired: Schema.Boolean },
  Tick: { now: Schema.DateTimeUtc },
  PickLocation: { id: Schema.String },
  Show: { panel: Panel },
  Submit: { change: Change },
  Saved: { panel: Panel, focus: Schema.NullOr(Schema.DateTimeUtc) },
});

export type H = Html.H<Message>;
export const show = (panel: Panel) => Message.Show({ panel });
export const submit = (change: Change) => Message.Submit({ change });
