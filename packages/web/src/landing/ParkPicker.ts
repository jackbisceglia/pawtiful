import { Array } from "effect";
import type { Html } from "effect/ui/html";

import { Icon } from "../ui/Icon.js";

/** Made-up parks. The first is the one chosen, and the one the visit beside it is planned for. */
export const Parks = [
  { name: "Maple Street Dog Park", going: "14 dogs" },
  { name: "Riverside Dog Run", going: "9 dogs" },
  { name: "Hillcrest Park", going: "6 dogs" },
  { name: "Orchard Field", going: "3 dogs" },
] as const;

/** A picture of the park dropdown, open with the first park chosen. */
export const ParkPicker = <M>(h: Html.H<M>) =>
  h.div.class("picker").children(
    h.div.class("picker__field").children(
      Icon(h, "mapPin"),
      h.span.class("picker__name").children(Parks[0].name),
      Icon(h, "chevronDown"),
    ),
    h.div.class("picker__list").children(
      Array.map(Parks, ({ name, going }, i) =>
        h.div
          .class("picker__park", i === 0 && "picker__park--chosen")
          .key(name)
          .children(
            h.span.class("picker__name").children(name),
            h.span.class("picker__going").children(going),
            h.span.class("picker__check").children(i === 0 && Icon(h, "check")),
          ),
      ),
    ),
  );
