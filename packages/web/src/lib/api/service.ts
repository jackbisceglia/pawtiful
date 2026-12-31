import type { Api } from "@pawtiful/core/modules/api/contract";
import type { UserId } from "@pawtiful/core/modules/users/contract/schema";
import { Context, Option } from "effect";
import type { HttpApiClient } from "effect/http-api";

export class ApiClient extends Context.Service<
  ApiClient,
  HttpApiClient.ForApi<typeof Api>
>()("@pawtiful/web/ApiClient") {}

/** The User who initiated work that can outlive its originating view. */
export const RequestUser = Context.Reference<Option.Option<UserId>>("@pawtiful/web/RequestUser", {
  defaultValue: Option.none,
});
