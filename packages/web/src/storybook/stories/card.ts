import { Card, Highlights, RowCard } from "../../ui/Card.js";
import { Hero, pinOf, Section, Specimen, StateMatrix } from "../docs.js";
import { worstCase } from "../fixtures.js";
import { pinned } from "../pinned.js";
import type { H } from "../model.js";

const body = (h: H, title: string, text: string) => [
  h.p.class("h4").children(title),
  h.p.class("small muted").children(text),
];

export const cardStory = (h: H) => [
  Hero(h, {
    eyebrow: "Component",
    title: "Card & highlights",
    lead: "White surfaces with a 10px radius, a hairline ring and a 1px drop: an edge, not a float. Interactive cards take the buttons’ 4% ink overlay on hover and sink on press.",
  }),
  Section(
    h,
    { title: "Card variants" },
    Specimen(
      h,
      { tint: true, layout: "grid-2" },
      Card(h, {}, ...body(h, "Raised", ".card: default surface for grouped content.")),
      Card(h, { variant: "flat" }, ...body(h, "Flat", ".card--flat: just the hairline ring, for cards nested inside other cards.")),
      Card(h, { variant: "sunken" }, ...body(h, "Sunken", ".card--sunken: wells and empty states.")),
      pinned(Card(h, { interactive: true }, ...body(h, "Interactive · hover", ".card--interactive: the whole card is the target.")), "hover"),
      Card(h, { variant: "sunken" }, ...body(h, "Empty", "No visits yet. Pick a time on the schedule to add one.")),
      Card(h, {}, ...body(h, worstCase.longTitle, worstCase.longDescription)),
    ),
  ),
  Section(
    h,
    {
      title: "Row card",
      description: "Media, a title with an optional muted line, and a small raised action. The whole card is the button, and the action is decoration (aria-hidden), so there’s never a button inside a button.",
    },
    Specimen(
      h,
      { tint: true },
      StateMatrix(h, ["default", "hover", "focus", "active"], [
        {
          label: "Row card",
          cell: (state) =>
            h.div.style({ width: "300px" }).children(
              pinned(
                RowCard(h, {
                  icon: "tree",
                  title: "About Griggs Park",
                  description: "Fenced · busiest 5–7 PM",
                  action: "Details",
                }),
                pinOf(state),
              ),
            ),
        },
        {
          label: "No description",
          cell: (state) =>
            h.div.style({ width: "300px" }).children(
              pinned(RowCard(h, { icon: "calendar", title: "Your visits", action: "Open" }), pinOf(state)),
            ),
        },
        {
          label: "Long text",
          cell: (state) =>
            h.div.style({ width: "300px" }).children(
              pinned(
                RowCard(h, {
                  icon: "tree",
                  title: worstCase.longTitle,
                  description: worstCase.longDescription,
                  action: "Details",
                }),
                pinOf(state),
              ),
            ),
        },
      ]),
    ),
  ),
  Section(
    h,
    {
      title: "Highlights",
      description: "A brand icon, a line and an optional muted detail. Used in the park’s About sheet.",
    },
    Specimen(
      h,
      {},
      h.div.style({ maxWidth: "560px" }).children(
        Highlights(h, [
          { icon: "fence", title: "Fenced, double gate", description: "Griggs Rd entrance" },
          { icon: "clock", title: "Off-leash hours", description: "See posted signs" },
          { icon: "droplet", title: "Water fountain", description: "Off November to April" },
          { icon: "tree", title: "Shade on the west side" },
          { icon: "bench", title: worstCase.longTitle, description: worstCase.longDescription },
        ]),
      ),
    ),
  ),
];
