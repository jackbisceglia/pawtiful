import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api";

import { UpdateUserInput, User } from "../../users/contract/schema.js";
import { SessionMiddleware } from "./middleware/session.js";

export type UpdateUserRequest = typeof UpdateUserRequest.Type;
export const UpdateUserRequest = UpdateUserInput.check(
  Schema.isMinProperties(1, {
    message: "At least one field must be provided",
  }),
);

export const UserGroup = HttpApiGroup.make("user")
  .add(
    HttpApiEndpoint.get("get", "/", { success: User }),
    HttpApiEndpoint.patch("update", "/", {
      payload: UpdateUserRequest,
      success: User,
    }),
    HttpApiEndpoint.delete("remove", "/", {
      success: HttpApiSchema.NoContent,
    }),
  )
  .middleware(SessionMiddleware)
  .prefix("/user");
