import { Array, Boolean } from "effect";

import { Icon } from "../../ui/Icon.js";
import { Hero, Note, Section } from "../docs.js";
import type { H } from "../model.js";
import { defaultStory, entries } from "../registry.js";

export const OverviewStory = (h: H, href: (story: string) => string) => [
  Hero(h, {
    eyebrow: "Pawtiful · storybook",
    title: "Friendly, calm, and quick to say yes",
    lead: "Every component in the real stack, in every state, before it goes into a screen. Dev builds only: production has no /storybook. The park page prototype (tools/design-system/explorations/2026-12-18-slots-minimal) is the spec; the Park page story rebuilds it from these components.",
  }),
  Section(
    h,
    { title: "Pages" },
    h.div.class("page-cards").children(
      Array.map(
        Array.filter(entries, (entry) => entry.id !== defaultStory),
        (entry) =>
          Boolean.match(entry.soon === true, {
            onTrue: () =>
              h.div
                .class("card card--sunken page-card")
                .key(entry.id)
                .children(
                  h.span.class("promo__media").children(Icon(h, entry.icon)),
                  h.span.class("promo__body").children(
                    h.span.class("promo__title").children(entry.label),
                    h.span.class("promo__desc").children(`${entry.summary} · not ported yet`),
                  ),
                ),
            onFalse: () =>
              h.a
                .class("card card--interactive page-card")
                .key(entry.id)
                .attr("href", href(entry.id))
                .children(
                  h.span.class("promo__media").children(Icon(h, entry.icon)),
                  h.span.class("promo__body").children(
                    h.span.class("promo__title").children(entry.label),
                    h.span.class("promo__desc").children(entry.summary),
                  ),
                  h.span.class("btn btn--secondary btn--xs").attr("aria-hidden", "true").children("View"),
                ),
          }),
      ),
    ),
  ),
  Section(
    h,
    { title: "Locked decisions" },
    h.ul.class("notes").children(
      Note(h, "check", h.b.children("Colour"), " pairs a gray-50 (#F9FAFB) page with white surfaces and gray text. Buttons and the Now pill use cobalt #3057B7. Coral #E5604F marks the now line."),
      Note(h, "check", h.b.children("Depth"), ": hairline rings, tight drops, filled buttons lit from above, hover and press as overlays. See Tokens."),
      Note(h, "check", h.b.children("Shape"), ": minimal radii: 4–6px on controls and tiles, 10px on floating surfaces."),
      Note(h, "check", h.b.children("Type"), " pairs Bricolage Grotesque headings and wordmark with Geist for body text and controls."),
      Note(h, "check", h.b.children("Schedule"), ": 30-minute slots labelled by their start, a flat list with dividers, only Join joins, tap the dogs for who’s going, a paw trail for open slots."),
      Note(h, "info", h.b.children("Dark mode"), " exists here only; the app is light-only for now."),
    ),
  ),
];
