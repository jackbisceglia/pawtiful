import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api";

import { EventNotFound } from "../../events/contract/errors.js";
import { LocationNotFound } from "../../locations/contract/errors.js";
import {
  VisitAlreadyExists,
  VisitAlreadyPassed,
  VisitGuestsInvalid,
  VisitNotFound,
} from "../../visits/contract/errors.js";
import {
  JoinEventInput,
  RescheduleVisitInput,
  ScheduleVisitInput,
  Visit,
  VisitGuestIds,
  VisitId,
  VisitWithEvent,
} from "../../visits/contract/schema.js";
import { SessionMiddleware } from "./middleware/session.js";

// `Schema.Struct` ignores unknown keys by default; `optionalKey(Never)` forbids mixing union branches.
export type ScheduleVisitRequest = typeof ScheduleVisitRequest.Type;
export const ScheduleVisitRequest = Schema.Struct({
  ...ScheduleVisitInput.fields,
  eventId: Schema.optionalKey(Schema.Never),
});

export type JoinEventRequest = typeof JoinEventRequest.Type;
export const JoinEventRequest = Schema.Struct({
  ...JoinEventInput.fields,
  locationId: Schema.optionalKey(Schema.Never),
  startsAt: Schema.optionalKey(Schema.Never),
});

export type CreateVisitRequest = typeof CreateVisitRequest.Type;
export const CreateVisitRequest = Schema.Union([
  ScheduleVisitRequest,
  JoinEventRequest,
]);

export type UpdateVisitGuestsRequest = typeof UpdateVisitGuestsRequest.Type;
export const UpdateVisitGuestsRequest = Schema.Struct({
  guestIds: VisitGuestIds,
  locationId: Schema.optionalKey(Schema.Never),
  startsAt: Schema.optionalKey(Schema.Never),
});

export type RescheduleVisitRequest = typeof RescheduleVisitRequest.Type;
export const RescheduleVisitRequest = Schema.Struct({
  ...RescheduleVisitInput.fields,
  guestIds: Schema.optionalKey(Schema.Never),
});

export type UpdateVisitRequest = typeof UpdateVisitRequest.Type;
export const UpdateVisitRequest = Schema.Union([
  UpdateVisitGuestsRequest,
  RescheduleVisitRequest,
]);

export const VisitsGroup = HttpApiGroup.make("visits")
  .add(
    HttpApiEndpoint.get("listUpcoming", "/", {
      success: Schema.Array(VisitWithEvent),
    }),
    HttpApiEndpoint.get("get", "/:visitId", {
      params: { visitId: VisitId },
      success: Visit,
      error: VisitNotFound.pipe(HttpApiSchema.status(404)),
    }),
    HttpApiEndpoint.post("create", "/", {
      payload: CreateVisitRequest,
      success: Visit.pipe(HttpApiSchema.status(201)),
      error: [
        LocationNotFound.pipe(HttpApiSchema.status(404)),
        EventNotFound.pipe(HttpApiSchema.status(404)),
        VisitAlreadyExists.pipe(HttpApiSchema.status(409)),
        VisitGuestsInvalid.pipe(HttpApiSchema.status(422)),
        VisitAlreadyPassed.pipe(HttpApiSchema.status(422)),
      ],
    }),
    HttpApiEndpoint.patch("update", "/:visitId", {
      params: { visitId: VisitId },
      payload: UpdateVisitRequest,
      success: Visit,
      error: [
        VisitNotFound.pipe(HttpApiSchema.status(404)),
        LocationNotFound.pipe(HttpApiSchema.status(404)),
        VisitAlreadyExists.pipe(HttpApiSchema.status(409)),
        VisitGuestsInvalid.pipe(HttpApiSchema.status(422)),
        VisitAlreadyPassed.pipe(HttpApiSchema.status(422)),
      ],
    }),
    HttpApiEndpoint.delete("cancel", "/:visitId", {
      params: { visitId: VisitId },
      success: HttpApiSchema.NoContent,
      error: [
        VisitNotFound.pipe(HttpApiSchema.status(404)),
        VisitAlreadyPassed.pipe(HttpApiSchema.status(422)),
      ],
    }),
  )
  .middleware(SessionMiddleware)
  .prefix("/visits");
