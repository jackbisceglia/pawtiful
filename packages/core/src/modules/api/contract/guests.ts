import { Effect, Schema } from "effect";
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
import { Session } from "./session.js";

export type GuestStatus = typeof GuestStatus.Type;
export const GuestStatus = Schema.Literals(["active", "archived"]);

/** Changes at least one of the Guest’s fields. */
export type UpdateGuestPayload = typeof UpdateGuestPayload.Type;
export const UpdateGuestPayload = UpdateGuestInput.check(
  Schema.isMinProperties(1),
);

const params = { guestId: GuestId };
const NotFound = GuestNotFound.pipe(HttpApiSchema.status(404));

/** The signed-in User’s own Guests. Deleting a Guest archives it. */
export const GuestsGroup = HttpApiGroup.make("guests")
  .add(
    HttpApiEndpoint.get("list", "/guests", {
      query: {
        status: GuestStatus.pipe(
          Schema.withDecodingDefaultKey(Effect.succeed("active" as const)),
        ),
      },
      success: Schema.Array(Guest),
    }),
    HttpApiEndpoint.post("create", "/guests", {
      payload: CreateGuestInput,
      success: Guest.pipe(HttpApiSchema.status(201)),
      error: GuestLimitReached.pipe(HttpApiSchema.status(409)),
    }),
    HttpApiEndpoint.patch("update", "/guests/:guestId", {
      params,
      payload: UpdateGuestPayload,
      success: Guest,
      error: [NotFound, GuestArchived.pipe(HttpApiSchema.status(409))],
    }),
    HttpApiEndpoint.delete("archive", "/guests/:guestId", {
      params,
      success: Guest,
      error: NotFound,
    }),
  )
  .middleware(Session);
