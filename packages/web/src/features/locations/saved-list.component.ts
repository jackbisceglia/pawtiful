import type { Location } from "@pawtiful/core/modules/locations/contract/schema";
import { Array, Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import type { Html } from "effect/ui/html";

import type { SavedLocationsResult } from "../../lib/locations/saved.query.js";
import { Routes } from "../../routes/index.js";
import { buttonClass } from "../../ui/Button.js";
import { MatchQueryState } from "../../ui/MatchQueryState.js";
import { LocationCard } from "./card.component.js";
import { SavedLocationsError } from "./saved-error.component.js";

const Empty = <M>(h: Html.H<M>) =>
  h.div.class("card empty").children(
    h.p.class("p muted").children("Open a park and select the star beside its name to save it here."),
    h.a.class(buttonClass({ size: "sm" })).attr("href", Routes.Locations.href()).children("Find a park"),
  );

const Cards = <M>(h: Html.H<M>, items: readonly Location[]) =>
  items.length === 0
    ? Empty(h)
    : h.ul.class("list").children(Array.map(items, (location) => LocationCard(h, {
      key: location.id,
      props: { location, heading: "h3", saved: Option.none() },
    })));

export const SavedLocationList = <M>(h: Html.H<M>, saved: SavedLocationsResult) => {
  // A failed refresh keeps the previous list unless the session has expired.
  const cards = AsyncResult.builder(saved)
    .onErrorTag("Unauthorized", () => null)
    .orElse(() => MatchQueryState(saved, {
      onInitial: () =>
        h.div.class("card row").attr("role", "status").children(
          h.span.class("sr-only").children("Loading saved parks…"),
          h.span.class("skeleton").style({ width: "40%", height: "2rem" }),
        ),
      onFailure: () => null,
      onSuccess: (items) => Cards(h, items),
    }));
  const error = AsyncResult.builder(saved)
    .onError((error, { waiting }) => SavedLocationsError(h, { props: { error, waiting } }))
    .orNull();

  return h.section.class("section").attr("aria-labelledby", "home-parks").children(
    h.h2.class("section__title").attr("id", "home-parks").children("My Parks"),
    cards,
    error,
  );
};
