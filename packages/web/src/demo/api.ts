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

import { DemoRoute } from "../routes.js";
import { Change, Message, Page, Panel } from "./model.js";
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

const errors: Record<string, string> = {
  Unauthorized: "Your session expired. Sign in again.",
  GuestLimitReached:
    "You can have up to 10 active dogs. Archive one before adding another.",
  GuestArchived: "That dog has been archived. Refresh and choose another.",
  GuestNotFound: "That dog is no longer available. Refresh the page.",
  EventNotFound:
    "Nobody is going at that time anymore. Refresh and schedule a new visit.",
  LocationNotFound: "Park not found. Choose another in Parks.",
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

const home = Effect.fnUntraced(function* (now: DateTime.Utc) {
  const { api } = yield* clients;
  const [locations, account] = yield* Effect.all(
    [api.locations.list(), session],
    {
      concurrency: "unbounded",
    },
  );
  const [upcoming, parks] = yield* Effect.all(
    [
      account.user ? api.visits.listUpcoming() : Effect.succeed([]),
      Effect.forEach(
        locations,
        (location) =>
          api.locations
            .listEvents({
              params: { locationId: location.id },
              query: { from: now, to: DateTime.add(now, { hours: 24 }) },
            })
            .pipe(
              Effect.map((events) =>
                events.map((event) => ({ location, event })),
              ),
            ),
        { concurrency: 4 },
      ),
    ],
    { concurrency: "unbounded" },
  );
  const activity = parks
    .flat()
    .sort(
      (a, b) =>
        DateTime.toEpochMillis(a.event.startsAt) -
        DateTime.toEpochMillis(b.event.startsAt),
    );
  return Page.Home({ ...account, now, upcoming, activity });
});

export const Load = Command.make(
  "LoadPage",
  {
    args: {
      route: DemoRoute,
      day: Schema.String,
      focus: Schema.NullOr(Schema.DateTimeUtc),
    },
  },
  Effect.fnUntraced(function* ({ route, day, focus }) {
    const { api } = yield* clients;
    const now = floorToQuarterHour(yield* DateTime.now);
    if (route._tag === "Home")
      return Message.Loaded({ page: yield* home(now), focus: null });
    if (route._tag === "Profile")
      return Message.Loaded({
        page: Page.Profile(yield* session),
        focus: null,
      });
    if (route._tag === "Parks")
      return Message.Loaded({
        page: Page.Parks({ locations: yield* api.locations.list() }),
        focus: null,
      });
    const location = yield* api.locations.get({
      params: { locationId: route.params.id },
    });
    const date = day || localDay(focus ?? now, location.timezone);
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
      page: Page.Location({ location, day: date, now, events, ...account }),
      focus: day === "" ? (focus ?? now) : focus,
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
