import { Hero, pinOf, Section, Specimen, StateMatrix } from "../docs.js";
import type { H } from "../model.js";

export const typographyStory = (h: H) => [
  Hero(h, {
    eyebrow: "Foundations",
    title: "Typography",
    lead: "Plus Jakarta Sans throughout the interface: 700 for headings, 600 for labels and emphasis, 400 for body, with tight tracking on large sizes. Nunito 900 appears only in the wordmark.",
  }),
  Section(
    h,
    { title: "Headings", description: "Headings balance their lines and tighten their tracking as they get bigger." },
    Specimen(
      h,
      { layout: "stack" },
      h.p.class("display").children("Griggs Park"),
      h.p.class("h1").children("Griggs Park"),
      h.p.class("h2").children("Today’s schedule"),
      h.p.class("h3").children("About Griggs Park"),
      h.p.class("h4").children("Your visits"),
      h.p.class("h2").children("The Larz Anderson Park Off-Leash Meadow (Upper Field, near the Temple)"),
    ),
  ),
  Section(
    h,
    { title: "Body text" },
    Specimen(
      h,
      { layout: "stack" },
      h.div.class("stack").style({ maxWidth: "640px" }).children(
        h.p.class("lead").children("12 dogs visiting today · 3 there now"),
        h.p
          .class("p")
          .children(
            "A neighbourhood green off Beacon Street with a pond, big shade trees, and a regular crew of morning and after-work dogs. Birdie is usually there by five.",
          ),
        h.p.class("p muted").children("Muted: secondary information like an address or a description under a bold title."),
        h.p.class("small muted").children("Small muted: metadata in rows, such as “3 dogs · here now”."),
        h.p.class("caption").children("Caption: timestamps and fine print. 12/16, 500."),
        h.p.class("eyebrow").children("Eyebrow · section label"),
        h.p.class("p").children("Inline ", h.a.class("link").attr("href", "#").children("link to directions"), " sits in running text with a soft underline that firms up on hover."),
        h.p.class("p tabular").children("Tabular numbers: 5:00 · 5:30 · 11:30 · 1,284 dogs"),
      ),
    ),
  ),
  Section(
    h,
    { title: "Wordmark" },
    Specimen(h, { layout: "row" }, h.span.class("lockup__word").style({ fontSize: "40px" }).children("pawtiful")),
  ),
  Section(
    h,
    { title: "Link states" },
    Specimen(
      h,
      {},
      StateMatrix(h, ["default", "hover", "focus", "active"], [
        {
          label: "Link",
          cell: (state) => {
            const pin = pinOf(state);
            return h.a
              .class("link", pin !== undefined && `is-${pin}`)
              .attrs({ href: "#", tabindex: "-1" })
              .children("Directions");
          },
        },
      ]),
    ),
  ),
];
