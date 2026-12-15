import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup } from "effect/http-api";

import { UpdateUserInput, User } from "../../users/contract/schema.js";
import { Session } from "./session.js";

/** Changes at least one profile field; `photo: null` removes the photo. */
export type UpdateUserPayload = typeof UpdateUserPayload.Type;
export const UpdateUserPayload = UpdateUserInput.check(
  Schema.isMinProperties(1),
);

/** The signed-in User’s own profile and account. */
export const UserGroup = HttpApiGroup.make("user")
  .add(
    HttpApiEndpoint.get("get", "/user", { success: User }),
    HttpApiEndpoint.patch("update", "/user", {
      payload: UpdateUserPayload,
      success: User,
    }),
    HttpApiEndpoint.delete("remove", "/user"),
  )
  .middleware(Session);
