import "./marketing.css";

import { Array, Schema } from "effect";
import { UiSchema, type View } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";

import { Lockup } from "../../components/Mark.js";
import { buttonClass } from "../../ui/Button.js";
import { Backdrop } from "./art/Backdrop.js";
import { ParkPicker, VisitDemo } from "./Walkthrough.js";

/** Where the main button leads. Point it at the parks once the app has a page for them. */
const ENTRY_ID = "how-it-works";
const ENTRY_HREF = `/#${ENTRY_ID}`;
const STEPS_TITLE_ID = `${ENTRY_ID}-title`;
const Entry = Html.ref("Entry", "section");

const LandingMessage = UiSchema.TaggedEnum({
  FollowedEntryLink: {},
  FocusedEntry: {},
});
type LandingMessage = typeof LandingMessage.Type;

type H = Html.H<LandingMessage>;

const HeadingLines = (h: H, lines: readonly string[]) =>
  Array.map(lines, (line) => h.span.class("heading__line").key(line).children(line, " "));

type StepOptions = { readonly title: string; readonly detail: string; readonly picture: View.Input<LandingMessage> };

const Step = (h: H, { title, detail, picture }: StepOptions) =>
  h.li.class("step").children(
    // A picture of the app, not controls: the words beside it say the same thing.
    h.div.class("step__picture").attrs({ inert: "", "aria-hidden": "true" }).children(picture),
    h.h3.class("step__title").children(title),
    h.p.class("step__detail").children(detail),
  );

export const LandingPage = Html.component({
  name: "LandingPage",
  model: Schema.Struct({}),
  message: LandingMessage,
}).make({
  init: () => ({}),
  update: {
    // The router scrolls to an in-page link but leaves focus behind, so the next Tab would jump back up.
    FollowedEntryLink: ($) =>
      $.run(HtmlCommand.focus(Entry, () => LandingMessage.FocusedEntry(), { preventScroll: true })),
    FocusedEntry: ($) => $.model,
  },
  view: (h) =>
    h.div.class("landing").children(
      h.header.class("masthead wrap").children(
        h.a.attrs({ href: "/", "aria-label": "Pawtiful" }).class("masthead__home").attr("data-backdrop", "words").children(Lockup(h)),
        h.p.class("masthead__note").attr("data-backdrop", "words").children("Coming soon"),
      ),
      h.main.children(
        h.section.class("hero").children(
          Backdrop(h),
          h.div.class("hero__inner wrap").children(
            h.div.class("hero__layout").children(
              h.div.class("hero__words").attr("data-backdrop", "words").children(
                h.h1.class("display").children(HeadingLines(h, ["The dog park is better", "with company."])),
                h.p
                  .class("hero__lead")
                  .children("See who’s going to your dog park and when. Pick a time and say which dogs you’ll bring."),
                h.a
                  .class(buttonClass({ variant: "secondary", size: "lg" }))
                  .attr("href", ENTRY_HREF)
                  .on("click", LandingMessage.FollowedEntryLink())
                  .children(h.span.children("See how it works")),
              ),
              h.div.class("hero__dogs").attr("data-backdrop", "dogs"),
            ),
          ),
        ),
        h.section
          .class("steps wrap")
          .ref(Entry)
          .attrs({ id: ENTRY_ID, tabindex: "-1", "aria-labelledby": STEPS_TITLE_ID })
          .children(
            h.h2.class("steps__title").attrs({ id: STEPS_TITLE_ID }).children(HeadingLines(h, ["A shared schedule", "for your dog park."])),
            h.ol.class("steps__list").children(
              Step(h, {
                title: "Find your park",
                detail: "Choose your dog park to see today’s schedule. No\u00a0account needed to look.",
                picture: ParkPicker(h),
              }),
              Step(h, {
                title: "Plan your visit",
                detail: "See which dogs are going, then join them. You can change your plans at any time.",
                picture: VisitDemo(h, { key: "visit" }),
              }),
            ),
          ),
      ),
      h.footer.class("footer").children(
        Backdrop(h),
        h.div.class("footer__inner wrap").children(
          h.div.attr("data-backdrop", "words").children(Lockup(h)),
          h.p.attr("data-backdrop", "words").children("© 2026"),
        ),
      ),
    ),
});
