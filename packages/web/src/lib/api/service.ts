import { Api } from "@pawtiful/core/modules/api/contract";
import { Context } from "effect";
import { HttpApiClient } from "effect/http-api";

export class ApiClient extends Context.Service<ApiClient>()("@pawtiful/web/ApiClient", {
  make: HttpApiClient.make(Api),
}) {}
