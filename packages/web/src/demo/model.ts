import {
  CreateVisitRequest,
  UpdateVisitRequest,
} from "@pawtiful/core/modules/api/contract/visits";
import { Guest, GuestId } from "@pawtiful/core/modules/guests/contract/schema";
import {
  Location,
  LocationId,
} from "@pawtiful/core/modules/locations/contract/schema";
import { PublicUser } from "@pawtiful/core/modules/users/contract/schema";
import {
  EventWithVisits,
  VisitId,
  VisitWithEvent,
} from "@pawtiful/core/modules/visits/contract/schema";
import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import type { Html } from "effect/ui/html";

const account = {
  user: Schema.NullOr(PublicUser),
  guests: Schema.Array(Guest),
};

export type Page = typeof Page.Type;
export const Page = UiSchema.TaggedEnum({
  Home: {
    ...account,
    now: Schema.DateTimeUtc,
    upcoming: Schema.Array(VisitWithEvent),
    activity: Schema.Array(
      Schema.Struct({ location: Location, event: EventWithVisits }),
    ),
  },
  Parks: { locations: Schema.Array(Location) },
  Profile: account,
  Location: {
    ...account,
    location: Location,
    day: Schema.String,
    now: Schema.DateTimeUtc,
    events: Schema.Array(EventWithVisits),
  },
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
  PickLocation: { id: LocationId },
  Show: { panel: Panel },
  Submit: { change: Change },
  Saved: { panel: Panel, focus: Schema.NullOr(Schema.DateTimeUtc) },
});

export type H = Html.H<Message>;
export const show = (panel: Panel) => Message.Show({ panel });
export const submit = (change: Change) => Message.Submit({ change });
