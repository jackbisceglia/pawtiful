import { Icon } from "../../ui/Icon.js";
import { Hero, Note, Section } from "../docs.js";
import type { H } from "../model.js";
import { entries } from "../registry.js";

export const overviewStory = (h: H, href: (story: string) => string) => [
  Hero(h, {
    eyebrow: "Pawtiful · storybook",
    title: "Friendly, calm, and quick to say yes",
    lead: "Every component in the real stack, in every state, before it goes into a screen. Dev builds only: production has no /storybook. The spec is tools/design-system/ (PR #11); this page replaces those static docs one component at a time.",
  }),
  Section(
    h,
    { title: "Pages" },
    h.div.class("page-cards").children(
      entries
        .filter((entry) => entry.id !== "overview")
        .map((entry) =>
          entry.soon === true
            ? h.div
                .class("card card--sunken page-card")
                .key(entry.id)
                .children(
                  h.span.class("promo__media").children(Icon(h, entry.icon)),
                  h.span.class("promo__body").children(
                    h.span.class("promo__title").style({ display: "block" }).children(entry.label),
                    h.span.class("promo__desc").style({ display: "block" }).children(`${entry.summary} · not ported yet`),
                  ),
                )
            : h.a
                .class("card card--interactive page-card")
                .key(entry.id)
                .attr("href", href(entry.id))
                .children(
                  h.span.class("promo__media").children(Icon(h, entry.icon)),
                  h.span.class("promo__body").children(
                    h.span.class("promo__title").style({ display: "block" }).children(entry.label),
                    h.span.class("promo__desc").style({ display: "block" }).children(entry.summary),
                  ),
                  h.span.class("btn btn--pill btn--sm").attr("aria-hidden", "true").children("View"),
                ),
        ),
    ),
  ),
  Section(
    h,
    { title: "Locked decisions" },
    h.ul.class("notes").children(
      Note(h, "check", h.b.children("Palette"), ": Petrol + Tangerine (#0C4A5C / #E8651E). The others are here for comparison only."),
      Note(h, "check", h.b.children("Shape"), ": 12px cards and sections, 10px buttons (--radius-control); chips, badges and avatars stay round."),
      Note(h, "check", h.b.children("Type"), ": Plus Jakarta Sans for the UI, Nunito 900 only in the wordmark."),
      Note(h, "check", h.b.children("Schedule"), ": Visits start on the hour or half hour (30-minute slots)."),
      Note(h, "info", h.b.children("Dark mode"), " exists here only; the app is light-only for now."),
    ),
  ),
];
