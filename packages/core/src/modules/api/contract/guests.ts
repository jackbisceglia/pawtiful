import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api";

import {
  GuestArchived,
  GuestLimitReached,
  GuestNotFound,
} from "../../guests/contract/errors.js";
import {
  CreateGuestInput,
  Guest,
  GuestId,
  UpdateGuestInput,
} from "../../guests/contract/schema.js";
import { SessionMiddleware } from "./middleware/session.js";

export type GuestStatusFilter = typeof GuestStatusFilter.Type;
export const GuestStatusFilter = Schema.Literals(["active", "archived"]);

export type ListGuestsQuery = typeof ListGuestsQuery.Type;
export const ListGuestsQuery = Schema.Struct({
  status: Schema.optional(GuestStatusFilter),
});

export type UpdateGuestRequest = typeof UpdateGuestRequest.Type;
export const UpdateGuestRequest = UpdateGuestInput.check(
  Schema.isMinProperties(1, {
    message: "At least one field must be provided",
  }),
);

export const GuestsGroup = HttpApiGroup.make("guests")
  .add(
    HttpApiEndpoint.get("list", "/", {
      query: ListGuestsQuery,
      success: Schema.Array(Guest),
    }),
    HttpApiEndpoint.post("create", "/", {
      payload: CreateGuestInput,
      success: Guest.pipe(HttpApiSchema.status(201)),
      error: GuestLimitReached.pipe(HttpApiSchema.status(409)),
    }),
    HttpApiEndpoint.patch("update", "/:guestId", {
      params: { guestId: GuestId },
      payload: UpdateGuestRequest,
      success: Guest,
      error: [
        GuestNotFound.pipe(HttpApiSchema.status(404)),
        GuestArchived.pipe(HttpApiSchema.status(409)),
      ],
    }),
    HttpApiEndpoint.delete("archive", "/:guestId", {
      params: { guestId: GuestId },
      success: Guest,
      error: GuestNotFound.pipe(HttpApiSchema.status(404)),
    }),
  )
  .middleware(SessionMiddleware)
  .prefix("/guests");
