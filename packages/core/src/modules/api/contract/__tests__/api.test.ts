import { describe, expect, it } from "@effect/vitest";
import { Platform } from "alchemy/Http";
import {
  Array,
  Effect,
  Layer,
  Option,
  Order,
  Predicate,
  Schema,
  Struct,
} from "effect";
import { HttpApi, HttpApiBuilder, HttpApiTest } from "effect/http-api";

import { EventNotFound } from "../../../events/contract/errors.js";
import { CreateGuestInput } from "../../../guests/contract/schema.js";
import { PublicUser } from "../../../users/contract/schema.js";
import { VisitGuestsInvalid } from "../../../visits/contract/errors.js";
import {
  EventWithVisits,
  Visit,
  VisitId,
} from "../../../visits/contract/schema.js";
import { ListGuestsQuery, UpdateGuestRequest } from "../guests.js";
import { Api } from "../index.js";
import { NoStoreMiddleware } from "../middleware/no-store.js";
import { SessionMiddleware } from "../middleware/session.js";
import { UpdateUserRequest } from "../user.js";
import { CreateVisitRequest, UpdateVisitRequest } from "../visits.js";

const USER_ID = "00000000-0000-4000-8000-000000000001";
const GUEST_ID_1 = "00000000-0000-4000-8000-000000000011";
const GUEST_ID_2 = "00000000-0000-4000-8000-000000000012";
const EVENT_ID = "00000000-0000-4000-8000-000000000021";
const VISIT_ID = "00000000-0000-4000-8000-000000000031";
const LOCATION_ID = "griggs-park1";
const SAMPLE_PHOTO = "https://cdn.pawtiful.example/dogs/william.jpg";
const SAMPLE_DATA_URI = "data:image/png;base64,iVBORw0KGgo=";
const SAMPLE_SLOT = "2026-12-05T22:00:00.000Z";
const SAMPLE_NOW = "2026-12-05T20:00:00.000Z";

const unused = () => Effect.die("unused");

describe("Pawtiful HTTP API route inventory", () => {
  it("declares the complete MVP endpoint table in Api", () => {
    const routes: string[] = [];
    const privateEndpoints: string[] = [];
    const statuses = new Map<
      string,
      { readonly success: number[]; readonly error: number[] }
    >();

    HttpApi.reflect(Api, {
      onGroup: () => undefined,
      onEndpoint: ({ group, endpoint, successes, errors }) => {
        const key = `${group.identifier}:${endpoint.identifier} ${endpoint.method} ${endpoint.path}`;
        routes.push(key);
        if (errors.has(401)) {
          privateEndpoints.push(`${group.identifier}:${endpoint.identifier}`);
        }
        statuses.set(key, {
          success: Array.sort(successes.keys(), Order.Number),
          error: Array.sort(errors.keys(), Order.Number),
        });
      },
    });

    expect(routes).toEqual([
      "health:get GET /api/health",
      "auth:get GET /api/auth/*",
      "auth:post POST /api/auth/*",
      "user:get GET /api/user",
      "user:update PATCH /api/user",
      "user:remove DELETE /api/user",
      "guests:list GET /api/guests",
      "guests:create POST /api/guests",
      "guests:update PATCH /api/guests/:guestId",
      "guests:archive DELETE /api/guests/:guestId",
      "locations:listSaved GET /api/locations/saved",
      "locations:save PUT /api/locations/:locationId/saved",
      "locations:unsave DELETE /api/locations/:locationId/saved",
      "locations:list GET /api/locations",
      "locations:get GET /api/locations/:locationId",
      "locations:listEvents GET /api/locations/:locationId/events",
      "visits:listUpcoming GET /api/visits",
      "visits:get GET /api/visits/:visitId",
      "visits:create POST /api/visits",
      "visits:update PATCH /api/visits/:visitId",
      "visits:cancel DELETE /api/visits/:visitId",
    ]);

    expect(privateEndpoints).toEqual([
      "user:get",
      "user:update",
      "user:remove",
      "guests:list",
      "guests:create",
      "guests:update",
      "guests:archive",
      "locations:listSaved",
      "locations:save",
      "locations:unsave",
      "visits:listUpcoming",
      "visits:get",
      "visits:create",
      "visits:update",
      "visits:cancel",
    ]);

    expect(statuses.get("health:get GET /api/health")).toEqual({
      success: [200],
      error: [],
    });
    expect(statuses.get("user:remove DELETE /api/user")).toEqual({
      success: [204],
      error: [401],
    });
    expect(statuses.get("guests:create POST /api/guests")).toEqual({
      success: [201],
      error: [401, 409],
    });
    expect(statuses.get("locations:list GET /api/locations")).toEqual({
      success: [200],
      error: [],
    });
    expect(
      statuses.get("locations:listSaved GET /api/locations/saved"),
    ).toEqual({
      success: [200],
      error: [401],
    });
    expect(statuses.get("visits:create POST /api/visits")).toEqual({
      success: [201],
      error: [401, 404, 409, 422],
    });
    expect(statuses.get("visits:cancel DELETE /api/visits/:visitId")).toEqual({
      success: [204],
      error: [401, 404, 422],
    });
  });
});

describe("API contract DTO validation", () => {
  it("validates UpdateUserRequest and trims displayName", () => {
    const decoded = Schema.decodeSync(UpdateUserRequest)({
      displayName: "  Jack  ",
      photo: null,
    });
    expect(decoded).toEqual({ displayName: "Jack", photo: null });

    expect(
      Schema.decodeSync(UpdateUserRequest)({ photo: SAMPLE_DATA_URI }),
    ).toEqual({ photo: SAMPLE_DATA_URI });

    expect(Schema.decodeOption(UpdateUserRequest)({})).toSatisfy(Option.isNone);
    expect(
      Schema.decodeOption(UpdateUserRequest)({ displayName: "   " }),
    ).toSatisfy(Option.isNone);
    expect(
      Schema.decodeOption(UpdateUserRequest)({
        photo: "http://insecure.example/a.png",
      }),
    ).toSatisfy(Option.isNone);
  });

  it("rejects null bytes in profile names", () => {
    expect(
      Schema.decodeOption(UpdateUserRequest)({ displayName: "A\0B" }),
    ).toSatisfy(Option.isNone);
    expect(Schema.decodeOption(UpdateGuestRequest)({ name: "A\0B" })).toSatisfy(
      Option.isNone,
    );
  });

  it.each([
    "https://?",
    "https://%",
    "https://example.com/a\0b",
    "data:image/png;base64,A",
  ])("rejects malformed photo %j on writes", (photo) => {
    expect(Schema.decodeOption(UpdateUserRequest)({ photo })).toSatisfy(
      Option.isNone,
    );
    expect(
      Schema.decodeOption(CreateGuestInput)({ name: "Robin", photo }),
    ).toSatisfy(Option.isNone);
    expect(Schema.decodeOption(UpdateGuestRequest)({ photo })).toSatisfy(
      Option.isNone,
    );
  });

  it("validates Guest requests and query filter", () => {
    expect(
      Schema.decodeSync(CreateGuestInput)({
        name: "  William  ",
        photo: SAMPLE_PHOTO,
      }),
    ).toEqual({ name: "William", photo: SAMPLE_PHOTO });

    expect(
      Schema.decodeUnknownOption(CreateGuestInput)({ name: "William" }),
    ).toSatisfy(Option.isNone);

    expect(Schema.decodeOption(UpdateGuestRequest)({})).toSatisfy(
      Option.isNone,
    );

    expect(Schema.decodeSync(ListGuestsQuery)({})).toEqual({});
    expect(Schema.decodeSync(ListGuestsQuery)({ status: "archived" })).toEqual({
      status: "archived",
    });
    expect(
      Schema.decodeUnknownOption(ListGuestsQuery)({ status: "deleted" }),
    ).toSatisfy(Option.isNone);
  });

  it("enforces mutually exclusive Visit create and update payloads and 30-minute slots", () => {
    const schedule = Schema.decodeSync(CreateVisitRequest)({
      locationId: LOCATION_ID,
      startsAt: SAMPLE_SLOT,
      guestIds: [GUEST_ID_1],
    });
    expect(Predicate.hasProperty(schedule, "locationId")).toBe(true);

    const join = Schema.decodeSync(CreateVisitRequest)({
      eventId: EVENT_ID,
      guestIds: [GUEST_ID_1, GUEST_ID_2],
    });
    expect(Predicate.hasProperty(join, "eventId")).toBe(true);

    expect(
      Schema.decodeUnknownOption(CreateVisitRequest)({
        eventId: EVENT_ID,
        locationId: LOCATION_ID,
        startsAt: SAMPLE_SLOT,
        guestIds: [GUEST_ID_1],
      }),
    ).toSatisfy(Option.isNone);

    expect(
      Schema.decodeOption(CreateVisitRequest)({
        locationId: LOCATION_ID,
        startsAt: "2026-12-05T22:15:00.000Z",
        guestIds: [GUEST_ID_1],
      }),
    ).toSatisfy(Option.isNone);

    expect(
      Schema.decodeOption(CreateVisitRequest)({
        eventId: EVENT_ID,
        guestIds: [GUEST_ID_1, GUEST_ID_1],
      }),
    ).toSatisfy(Option.isNone);
    expect(
      Schema.decodeOption(CreateVisitRequest)({
        eventId: EVENT_ID,
        guestIds: [],
      }),
    ).toSatisfy(Option.isNone);

    expect(
      Schema.decodeOption(UpdateVisitRequest)({
        guestIds: [GUEST_ID_1],
      }),
    ).toSatisfy(Option.isSome);
    expect(
      Schema.decodeOption(UpdateVisitRequest)({
        locationId: LOCATION_ID,
        startsAt: SAMPLE_SLOT,
      }),
    ).toSatisfy(Option.isSome);
    expect(Schema.decodeUnknownOption(UpdateVisitRequest)({})).toSatisfy(
      Option.isNone,
    );
    expect(
      Schema.decodeUnknownOption(UpdateVisitRequest)({
        guestIds: [GUEST_ID_1],
        locationId: LOCATION_ID,
        startsAt: SAMPLE_SLOT,
      }),
    ).toSatisfy(Option.isNone);
  });

  it("strips email from PublicUser and rejects invalid EventWithVisits tags", () => {
    expect(Struct.keys(PublicUser.fields)).toEqual([
      "id",
      "displayName",
      "photo",
    ]);

    const rawEvent = {
      id: EVENT_ID,
      _tag: "implicit",
      locationId: LOCATION_ID,
      startsAt: SAMPLE_SLOT,
      details: { _tag: "implicit" },
      createdAt: SAMPLE_NOW,
      updatedAt: SAMPLE_NOW,
      visits: [
        {
          visitId: VISIT_ID,
          user: {
            id: USER_ID,
            email: "jack@example.com",
            displayName: "Jack",
            photo: null,
          },
          guests: [
            {
              id: GUEST_ID_1,
              name: "William",
              photo: SAMPLE_PHOTO,
            },
          ],
          createdAt: SAMPLE_NOW,
        },
      ],
    };

    const hydrated = Schema.decodeUnknownSync(EventWithVisits)(rawEvent);
    expect(hydrated.visits).toHaveLength(1);
    expect(Predicate.hasProperty(hydrated.visits[0]?.user, "email")).toBe(
      false,
    );

    expect(
      Schema.decodeUnknownOption(EventWithVisits)({
        ...rawEvent,
        details: { _tag: "explicit" },
      }),
    ).toSatisfy(Option.isNone);
  });
});

describe("Api contract HTTP encoding", () => {
  it.effect("encodes 201, 204, and shared-status tagged domain errors", () =>
    Effect.gen(function* () {
      const sampleVisit = yield* Schema.decodeEffect(Visit)({
        id: VISIT_ID,
        eventId: EVENT_ID,
        userId: USER_ID,
        guestIds: [GUEST_ID_1],
        createdAt: SAMPLE_NOW,
        updatedAt: SAMPLE_NOW,
      });

      const schedulePayload = yield* Schema.decodeEffect(CreateVisitRequest)({
        locationId: LOCATION_ID,
        startsAt: SAMPLE_SLOT,
        guestIds: [GUEST_ID_1],
      });
      const joinPayload = yield* Schema.decodeEffect(CreateVisitRequest)({
        eventId: EVENT_ID,
        guestIds: [GUEST_ID_1],
      });
      const invalidGuestsPayload = yield* Schema.decodeEffect(
        CreateVisitRequest,
      )({
        locationId: LOCATION_ID,
        startsAt: SAMPLE_SLOT,
        guestIds: [GUEST_ID_1, GUEST_ID_2],
      });
      const visitId = yield* Schema.decodeEffect(VisitId)(VISIT_ID);

      const VisitsTestLayer = HttpApiBuilder.group(Api, "visits", (handlers) =>
        handlers
          .handle("listUpcoming", unused)
          .handle("get", unused)
          .handle("create", ({ payload }) => {
            if (payload.eventId !== undefined) {
              return Effect.fail(
                new EventNotFound({ eventId: payload.eventId }),
              );
            }
            if (Array.length(payload.guestIds) === 2) {
              return Effect.fail(
                new VisitGuestsInvalid({ guestIds: payload.guestIds }),
              );
            }
            return Effect.succeed(sampleVisit);
          })
          .handle("update", unused)
          .handle("cancel", () => Effect.void),
      );

      const MiddlewareLayer = Layer.merge(
        Layer.succeed(SessionMiddleware, (httpEffect) => httpEffect),
        Layer.succeed(NoStoreMiddleware, (httpEffect) => httpEffect),
      );

      const client = yield* HttpApiTest.groups(Api, ["visits"]).pipe(
        Effect.provide(
          Layer.merge(VisitsTestLayer, Platform).pipe(
            Layer.provideMerge(MiddlewareLayer),
          ),
        ),
      );

      const [createdVisit, createdResponse] = yield* client.visits.create({
        payload: schedulePayload,
        responseMode: "decoded-and-response",
      });
      expect(createdResponse.status).toBe(201);
      expect(createdVisit).toEqual(sampleVisit);

      const missingEvent = yield* client.visits.create({
        payload: joinPayload,
        responseMode: "response-only",
      });
      expect(missingEvent.status).toBe(404);
      expect(yield* missingEvent.json).toEqual({
        _tag: "EventNotFound",
        eventId: EVENT_ID,
      });

      const invalidGuests = yield* client.visits.create({
        payload: invalidGuestsPayload,
        responseMode: "response-only",
      });
      expect(invalidGuests.status).toBe(422);
      expect(yield* invalidGuests.json).toEqual({
        _tag: "VisitGuestsInvalid",
        guestIds: [GUEST_ID_1, GUEST_ID_2],
      });

      const [, canceledResponse] = yield* client.visits.cancel({
        params: { visitId },
        responseMode: "decoded-and-response",
      });
      expect(canceledResponse.status).toBe(204);
    }),
  );
});
