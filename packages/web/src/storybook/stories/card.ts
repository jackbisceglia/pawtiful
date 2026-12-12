import { Card, Highlights, RowCard } from "../../ui/Card.js";
import { Hero, pinOf, Section, Specimen, StateMatrix } from "../docs.js";
import { worstCase } from "../fixtures.js";
import type { H } from "../model.js";

const body = (h: H, title: string, text: string) => [
  h.p.class("h4").children(title),
  h.p.class("small muted").children(text),
];

export const cardStory = (h: H) => [
  Hero(h, {
    eyebrow: "Component",
    title: "Card & highlights",
    lead: "Cards are crisp (12px radius) with a hairline border and a tight shadow. Interactive cards use the same hover as the pill: the shadow deepens, and a pill inside darkens its label at the same time.",
  }),
  Section(
    h,
    { title: "Card variants" },
    Specimen(
      h,
      { tint: true, layout: "grid-2" },
      Card(h, {}, ...body(h, "Raised", ".card: default surface for grouped content.")),
      Card(h, { variant: "flat" }, ...body(h, "Flat", ".card--flat: hairline border, no shadow, for cards nested inside other cards.")),
      Card(h, { variant: "sunken" }, ...body(h, "Sunken", ".card--sunken: wells and empty states.")),
      Card(h, { interactive: true, pin: "hover" }, ...body(h, "Interactive · hover", ".card--interactive: the whole card is the target.")),
      Card(h, { variant: "sunken" }, ...body(h, "Empty", "No visits yet. Pick a time on the schedule to add one.")),
      Card(h, {}, ...body(h, worstCase.longTitle, worstCase.longDescription)),
    ),
  ),
  Section(
    h,
    {
      title: "Row card (the reference)",
      description: "Media, a title with an optional muted line, and a grey pill. The whole card is the button, and the pill is decoration (aria-hidden), so there’s never a button inside a button.",
    },
    Specimen(
      h,
      { tint: true },
      StateMatrix(h, ["default", "hover", "focus", "active"], [
        {
          label: "Row card",
          cell: (state) =>
            h.div.style({ width: "300px" }).children(
              RowCard(h, {
                icon: "tree",
                title: "About Griggs Park",
                description: "Fenced · busiest 5–7 PM",
                action: "Details",
                pin: pinOf(state),
                inert: true,
              }),
            ),
        },
        {
          label: "No description",
          cell: (state) =>
            h.div.style({ width: "300px" }).children(
              RowCard(h, { icon: "calendar", title: "Your visits", action: "Open", pin: pinOf(state), inert: true }),
            ),
        },
        {
          label: "Long text",
          cell: (state) =>
            h.div.style({ width: "300px" }).children(
              RowCard(h, {
                icon: "tree",
                title: worstCase.longTitle,
                description: worstCase.longDescription,
                action: "Details",
                pin: pinOf(state),
                inert: true,
              }),
            ),
        },
      ]),
    ),
  ),
  Section(
    h,
    {
      title: "Highlight rows (the listing reference)",
      description: "An icon, a bold title and a muted description. Used inside the park’s About sheet. Icons sit in a soft brand tile so the column reads as a list, not decoration.",
    },
    Specimen(
      h,
      {},
      h.div.style({ maxWidth: "560px" }).children(
        Highlights(h, [
          { icon: "fence", title: "Fenced off-leash area", description: "A fully enclosed lawn, so recall-in-progress pups can run without a leash." },
          { icon: "droplet", title: "Water fountain", description: "Dog-height bowl by the main gate. Turned off from November to April." },
          { icon: "busy", title: "Busiest 5–7 PM", description: "The after-work crowd peaks around 6. Mornings before 8 are calmer." },
          { icon: "bench", title: worstCase.longTitle, description: worstCase.longDescription },
        ]),
      ),
    ),
  ),
];
