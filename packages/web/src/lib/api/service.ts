import type { Api } from "@pawtiful/core/modules/api/contract";
import { Context } from "effect";
import type { HttpApiClient } from "effect/http-api";

export class ApiClient extends Context.Service<
  ApiClient,
  HttpApiClient.ForApi<typeof Api>
>()("@pawtiful/web/ApiClient") {}
