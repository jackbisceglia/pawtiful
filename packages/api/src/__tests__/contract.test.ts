import { expect, it } from "@effect/vitest";
import { Api } from "@pawtiful/core/modules/api/contract/api";
import { Array, Record, Schema } from "effect";
import { HttpApi } from "effect/http-api";

it("declares a group's shared 401 once through its session middleware", () => {
  const repeated = new Set<string>();
  HttpApi.reflect(Api, {
    onGroup: () => undefined,
    onEndpoint({ group, errors }) {
      const unauthorized = errors.get(401);
      if (!unauthorized) return;

      const endpoints = Record.values(group.endpoints);
      if (
        endpoints.length > 1 &&
        Array.some(unauthorized, (schema) =>
          Array.every(endpoints, (endpoint) => endpoint.error.has(schema)),
        )
      )
        repeated.add(group.identifier);
    },
  });
  expect(
    [...repeated],
    "Move the repeated 401 in these groups to session middleware",
  ).toEqual([]);
});

it("requires a change in every JSON PATCH body", () => {
  const emptyPatches: string[] = [];
  HttpApi.reflect(Api, {
    onGroup: () => undefined,
    onEndpoint({ endpoint }) {
      if (endpoint.method !== "PATCH") return;
      const json = endpoint.payload.get("application/json");
      if (json && Array.some(json.schemas, (schema) => Schema.is(schema)({}))) {
        emptyPatches.push(endpoint.path);
      }
    },
  });
  expect(emptyPatches, "These PATCH schemas accept an empty object").toEqual(
    [],
  );
});
