import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api";

import { EventNotFound } from "../../events/contract/errors.js";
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
import { LocationNotFoundResponse } from "./locations.js";
import { Session } from "./session.js";

/** Schedules a Visit to a Location’s slot, or joins an existing Event. */
export type CreateVisitPayload = typeof CreateVisitPayload.Type;
export const CreateVisitPayload = Schema.Union([
  ScheduleVisitInput,
  JoinEventInput,
]);

/** Replaces the Visit’s Guests, or moves it to another Location or slot. */
export type UpdateVisitPayload = typeof UpdateVisitPayload.Type;
export const UpdateVisitPayload = Schema.Union([
  Schema.Struct({ guestIds: VisitGuestIds }),
  RescheduleVisitInput,
]);

const params = { visitId: VisitId };
const NotFound = VisitNotFound.pipe(HttpApiSchema.status(404));
const AlreadyExists = VisitAlreadyExists.pipe(HttpApiSchema.status(409));
const GuestsInvalid = VisitGuestsInvalid.pipe(HttpApiSchema.status(422));
const AlreadyPassed = VisitAlreadyPassed.pipe(HttpApiSchema.status(422));

/** The signed-in User’s own Visits. */
export const VisitsGroup = HttpApiGroup.make("visits")
  .add(
    HttpApiEndpoint.get("listUpcoming", "/visits", {
      success: Schema.Array(VisitWithEvent),
    }),
    HttpApiEndpoint.get("get", "/visits/:visitId", {
      params,
      success: Visit,
      error: NotFound,
    }),
    HttpApiEndpoint.post("create", "/visits", {
      payload: CreateVisitPayload,
      success: Visit.pipe(HttpApiSchema.status(201)),
      error: [
        LocationNotFoundResponse,
        EventNotFound.pipe(HttpApiSchema.status(404)),
        AlreadyExists,
        GuestsInvalid,
        AlreadyPassed,
      ],
    }),
    HttpApiEndpoint.patch("update", "/visits/:visitId", {
      params,
      payload: UpdateVisitPayload,
      success: Visit,
      error: [
        NotFound,
        LocationNotFoundResponse,
        AlreadyExists,
        GuestsInvalid,
        AlreadyPassed,
      ],
    }),
    HttpApiEndpoint.delete("cancel", "/visits/:visitId", {
      params,
      error: [NotFound, AlreadyPassed],
    }),
  )
  .middleware(Session);
