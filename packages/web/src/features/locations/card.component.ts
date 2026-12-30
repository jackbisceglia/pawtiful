import type { Location } from "@pawtiful/core/modules/locations/contract/schema";
import { Option } from "effect";
import type { Html } from "effect/ui/html";

import { Routes } from "../../routes/index.js";
import { Icon } from "../../ui/Icon.js";
import { Wash } from "./wash.component.js";

export const LocationCard = <M>(
  h: Html.H<M>,
  { id, title, city, region }: Location,
  heading: "h2" | "h3",
  saved: Option.Option<boolean> = Option.none(),
) =>
  h.li.key(id).children(
    h.a
      .class("card card--interactive row parks__location")
      .attr("href", Routes.Location.href({ params: { id } }))
      .children(
        Wash(h, "hover"),
        Wash(h, "press"),
        h.div.class("row__body").children(
          h[heading].class("parks__name").children(
            title,
            Option.isSome(saved) && h.span.class("parks__marker").children(
              saved.value && Icon(h, "star"),
              saved.value && h.span.class("sr-only").children("In My Parks"),
            ),
          ),
          h.p.class("parks__address").children(`${city}, ${region}`),
        ),
        Icon(h, "chevronRight"),
      ),
  );
