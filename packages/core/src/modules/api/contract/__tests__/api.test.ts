import { describe, expect, it } from "@effect/vitest";
import { Platform } from "alchemy/Http";
import { Effect, Layer, Schema } from "effect";
import { HttpApi, HttpApiBuilder, HttpApiTest } from "effect/http-api";

import { EventNotFound } from "../../../events/contract/errors.js";
import { EventTimeRange } from "../../../events/contract/schema.js";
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
    const statuses = new Map<
      string,
      { readonly success: number[]; readonly error: number[] }
    >();

    HttpApi.reflect(Api, {
      onGroup: () => undefined,
      onEndpoint: ({ group, endpoint, successes, errors }) => {
        const key = `${group.identifier}:${endpoint.identifier} ${endpoint.method} ${endpoint.path}`;
        routes.push(key);
        statuses.set(key, {
          success: [...successes.keys()].toSorted((a, b) => a - b),
          error: [...errors.keys()].toSorted((a, b) => a - b),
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
      "locations:list GET /api/locations",
      "locations:get GET /api/locations/:locationId",
      "locations:listEvents GET /api/locations/:locationId/events",
      "visits:listUpcoming GET /api/visits",
      "visits:get GET /api/visits/:visitId",
      "visits:create POST /api/visits",
      "visits:update PATCH /api/visits/:visitId",
      "visits:cancel DELETE /api/visits/:visitId",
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

    expect(Schema.decodeOption(UpdateUserRequest)({})._tag).toBe("None");
    expect(
      Schema.decodeOption(UpdateUserRequest)({ displayName: "   " })._tag,
    ).toBe("None");
    expect(
      Schema.decodeOption(UpdateUserRequest)({
        photo: "http://insecure.example/a.png",
      })._tag,
    ).toBe("None");
  });

  it("validates Guest requests and query filter", () => {
    expect(
      Schema.decodeSync(CreateGuestInput)({
        name: "  William  ",
        photo: SAMPLE_PHOTO,
      }),
    ).toEqual({ name: "William", photo: SAMPLE_PHOTO });

    expect(
      Schema.decodeUnknownOption(CreateGuestInput)({ name: "William" })._tag,
    ).toBe("None");

    expect(Schema.decodeOption(UpdateGuestRequest)({})._tag).toBe("None");

    expect(Schema.decodeSync(ListGuestsQuery)({})).toEqual({});
    expect(Schema.decodeSync(ListGuestsQuery)({ status: "archived" })).toEqual({
      status: "archived",
    });
    expect(
      Schema.decodeUnknownOption(ListGuestsQuery)({ status: "deleted" })._tag,
    ).toBe("None");
  });

  it("enforces EventTimeRange ordering and 31-day cap", () => {
    expect(
      Schema.decodeOption(EventTimeRange)({
        from: "2026-12-05T00:00:00.000Z",
        to: "2026-12-06T00:00:00.000Z",
      })._tag,
    ).toBe("Some");

    expect(
      Schema.decodeOption(EventTimeRange)({
        from: "2026-12-06T00:00:00.000Z",
        to: "2026-12-05T00:00:00.000Z",
      })._tag,
    ).toBe("None");

    expect(
      Schema.decodeOption(EventTimeRange)({
        from: "2026-12-01T00:00:00.000Z",
        to: "2027-01-15T00:00:00.000Z",
      })._tag,
    ).toBe("None");
  });

  it("enforces mutually exclusive Visit create and update payloads and 15-minute slots", () => {
    const schedule = Schema.decodeSync(CreateVisitRequest)({
      locationId: LOCATION_ID,
      startsAt: SAMPLE_SLOT,
      guestIds: [GUEST_ID_1],
    });
    expect("locationId" in schedule).toBe(true);

    const join = Schema.decodeSync(CreateVisitRequest)({
      eventId: EVENT_ID,
      guestIds: [GUEST_ID_1, GUEST_ID_2],
    });
    expect("eventId" in join).toBe(true);

    expect(
      Schema.decodeUnknownOption(CreateVisitRequest)({
        eventId: EVENT_ID,
        locationId: LOCATION_ID,
        startsAt: SAMPLE_SLOT,
        guestIds: [GUEST_ID_1],
      })._tag,
    ).toBe("None");

    expect(
      Schema.decodeOption(CreateVisitRequest)({
        locationId: LOCATION_ID,
        startsAt: "2026-12-05T22:07:00.000Z",
        guestIds: [GUEST_ID_1],
      })._tag,
    ).toBe("None");

    expect(
      Schema.decodeOption(CreateVisitRequest)({
        eventId: EVENT_ID,
        guestIds: [GUEST_ID_1, GUEST_ID_1],
      })._tag,
    ).toBe("None");
    expect(
      Schema.decodeOption(CreateVisitRequest)({
        eventId: EVENT_ID,
        guestIds: [],
      })._tag,
    ).toBe("None");

    expect(
      Schema.decodeOption(UpdateVisitRequest)({
        guestIds: [GUEST_ID_1],
      })._tag,
    ).toBe("Some");
    expect(
      Schema.decodeOption(UpdateVisitRequest)({
        locationId: LOCATION_ID,
        startsAt: SAMPLE_SLOT,
      })._tag,
    ).toBe("Some");
    expect(Schema.decodeUnknownOption(UpdateVisitRequest)({})._tag).toBe(
      "None",
    );
    expect(
      Schema.decodeUnknownOption(UpdateVisitRequest)({
        guestIds: [GUEST_ID_1],
        locationId: LOCATION_ID,
        startsAt: SAMPLE_SLOT,
      })._tag,
    ).toBe("None");
  });

  it("strips email from PublicUser and rejects invalid EventWithVisits tags", () => {
    expect(Object.keys(PublicUser.fields)).toEqual([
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
    expect("email" in (hydrated.visits[0]?.user ?? {})).toBe(false);

    expect(
      Schema.decodeUnknownOption(EventWithVisits)({
        ...rawEvent,
        details: { _tag: "explicit" },
      })._tag,
    ).toBe("None");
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
            if (payload.guestIds.length === 2) {
              return Effect.fail(
                new VisitGuestsInvalid({ guestIds: [...payload.guestIds] }),
              );
            }
            return Effect.succeed(sampleVisit);
          })
          .handle("update", unused)
          .handle("cancel", () => Effect.void),
      );

      const SessionLayer = Layer.succeed(
        SessionMiddleware,
        (httpEffect) => httpEffect,
      );

      const client = yield* HttpApiTest.groups(Api, ["visits"]).pipe(
        Effect.provide(
          Layer.merge(VisitsTestLayer, Platform).pipe(
            Layer.provideMerge(SessionLayer),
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
