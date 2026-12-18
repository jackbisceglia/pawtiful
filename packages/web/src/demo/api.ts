import { ApiUrl } from "@pawtiful/core/lib/config/api";
import { floorToQuarterHour } from "@pawtiful/core/lib/schema";
import { Api } from "@pawtiful/core/modules/api/contract";
import { CreateGuestInput } from "@pawtiful/core/modules/guests/contract/schema";
import { PublicUser } from "@pawtiful/core/modules/users/contract/schema";
import { createAuthClient } from "better-auth/client";
import { ConfigProvider, DateTime, Effect, Redacted, Schema } from "effect";
import { FetchHttpClient } from "effect/http";
import { HttpApiClient, HttpApiClientError } from "effect/http-api";
import { Command } from "effect/ui";

import { Change, Message, Panel } from "./model.js";
import { dayRange, localDay } from "./time.js";

const clients = Effect.gen(function* () {
  const baseUrl = yield* ApiUrl;
  const auth = createAuthClient({
    baseURL: baseUrl,
    fetchOptions: { credentials: "include" },
  });
  const api = yield* HttpApiClient.make(Api, { baseUrl });
  return { auth, api };
}).pipe(
  Effect.provideService(
    ConfigProvider.ConfigProvider,
    ConfigProvider.fromUnknown(import.meta.env),
  ),
  Effect.provide(FetchHttpClient.layer),
  Effect.cached,
  Effect.runSync,
);

const missingLocation =
  "Location not found. Open the home page to choose another.";
const errors: Record<string, string> = {
  Unauthorized: "Your session expired. Sign in again.",
  GuestLimitReached:
    "You can have up to 10 active dogs. Archive one before adding another.",
  GuestArchived: "That dog has been archived. Refresh and choose another.",
  GuestNotFound: "That dog is no longer available. Refresh the page.",
  EventNotFound:
    "Nobody is going at that time anymore. Refresh and schedule a new visit.",
  LocationNotFound: missingLocation,
  VisitNotFound: "That visit no longer exists. Refresh the schedule.",
  VisitAlreadyPassed:
    "That time has passed. Choose the current 15 minutes or later.",
  VisitAlreadyExists:
    "You already have a visit at that time. Choose another time or edit your visit.",
  VisitGuestsInvalid:
    "Choose 1–10 of your active dogs. Refresh if your list changed.",
};

const request = <E extends { readonly _tag: string } | string>(
  effect: Effect.Effect<Message, E>,
) =>
  effect.pipe(
    Effect.provideService(FetchHttpClient.RequestInit, {
      credentials: "include",
    }),
    Effect.timeout("15 seconds"),
    HttpApiClientError.wrap,
    Effect.catch((failure) => {
      const tag =
        typeof failure === "string"
          ? ""
          : failure instanceof HttpApiClientError.HttpApiClientError &&
              failure.status === 401
            ? "Unauthorized"
            : failure._tag;
      const error =
        typeof failure === "string"
          ? failure
          : (errors[tag] ??
            "Couldn’t reach Pawtiful. Check your connection and try again.");
      return Effect.succeed(
        Message.Failed({ error, expired: tag === "Unauthorized" }),
      );
    }),
  );

const session = Effect.gen(function* () {
  const { auth, api } = yield* clients;
  const { data, error } = yield* Effect.tryPromise(() => auth.getSession());
  if (error)
    return yield* Effect.fail("Couldn’t check your sign-in. Try again.");
  if (!data) return { user: null, guests: [] };
  const user = yield* Schema.decodeEffect(PublicUser)({
    id: data.user.id,
    displayName: data.user.name,
    photo: data.user.image ?? null,
  });
  const guests = yield* api.guests.list({ query: {} });
  return { user, guests };
});

export const Load = Command.make(
  "LoadSchedule",
  {
    args: {
      locationId: Schema.String,
      day: Schema.String,
      focus: Schema.NullOr(Schema.DateTimeUtc),
    },
  },
  Effect.fnUntraced(function* ({ locationId, day, focus }) {
    const { api } = yield* clients;
    const locations = yield* api.locations.list();
    const location = locations.find((item) => item.id === locationId);
    if (!location) return yield* Effect.fail(missingLocation);
    const now = floorToQuarterHour(yield* DateTime.now);
    const date = day || localDay(now, location.timezone);
    const [events, account] = yield* Effect.all(
      [
        api.locations.listEvents({
          params: { locationId: location.id },
          query: dayRange(date, location.timezone),
        }),
        session,
      ],
      { concurrency: "unbounded" },
    );
    return Message.Loaded({
      page: { locations, location, day: date, now, events, ...account },
      focus: day === "" ? now : focus,
    });
  }, request),
);

export const Save = Command.make(
  "SaveChange",
  { args: { change: Change } },
  Effect.fnUntraced(function* ({ change }) {
    const { api, auth } = yield* clients;
    let panel: Panel = Panel.Closed();
    let focus: DateTime.Utc | null = null;
    switch (change._tag) {
      case "Authenticate": {
        const email = change.email.trim().toLowerCase();
        const password = Redacted.value(change.password);
        const name = change.name?.trim();
        if (name === "") return yield* Effect.fail("Enter a display name.");
        const result = yield* Effect.tryPromise(() =>
          name === undefined
            ? auth.signIn.email({ email, password })
            : auth.signUp.email({ email, password, name }),
        );
        if (result.error)
          return yield* Effect.fail(
            result.error.message ?? "Check your email and password.",
          );
        if (name !== undefined) panel = Panel.Guests();
        break;
      }
      case "SignOut": {
        const { error } = yield* Effect.tryPromise(() => auth.signOut());
        if (error) return yield* Effect.fail("Couldn’t sign out. Try again.");
        break;
      }
      case "SaveGuest": {
        const payload = yield* Schema.decodeEffect(CreateGuestInput)({
          name: change.name,
          photo: change.photo.trim(),
        }).pipe(Effect.mapError(() => "Enter a name and an HTTPS photo URL."));
        if (change.guestId === null) yield* api.guests.create({ payload });
        else
          yield* api.guests.update({
            params: { guestId: change.guestId },
            payload,
          });
        panel = Panel.Guests();
        break;
      }
      case "ArchiveGuest":
        yield* api.guests.archive({ params: { guestId: change.guestId } });
        panel = Panel.Guests();
        break;
      case "CreateVisit":
        yield* api.visits.create({ payload: change.payload });
        break;
      case "UpdateVisit":
        yield* api.visits.update({
          params: { visitId: change.visitId },
          payload: change.payload,
        });
        focus = change.payload.startsAt ?? null;
        break;
      case "CancelVisit":
        yield* api.visits.cancel({ params: { visitId: change.visitId } });
        break;
    }
    return Message.Saved({ panel, focus });
  }, request),
);
