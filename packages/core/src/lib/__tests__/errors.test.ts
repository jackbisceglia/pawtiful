import { describe, expect, it } from "@effect/vitest";
import { Cause, Option, Predicate } from "effect";

import { findCause } from "../effect/errors.js";

type Coded = { readonly code: string };

const isCoded = (link: object): link is Coded =>
  Predicate.hasProperty(link, "code") && Predicate.isString(link.code);

describe("findCause", () => {
  it("returns the first matching link through nested causes", () => {
    const driver = { code: "23505" };
    const error = new Error("query failed", {
      cause: Cause.fail(new Error("sql failed", { cause: driver })),
    });

    expect(findCause(error, isCoded)).toEqual(Option.some(driver));
  });

  it("checks the error itself before its causes", () => {
    const error = { code: "outer", cause: { code: "inner" } };

    expect(findCause(error, isCoded)).toEqual(Option.some(error));
  });

  it("returns none when no link matches", () => {
    expect(findCause(new Error("plain"), isCoded)).toEqual(Option.none());
    expect(findCause(undefined, isCoded)).toEqual(Option.none());
  });
});
