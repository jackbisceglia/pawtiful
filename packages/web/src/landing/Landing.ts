import "./marketing.css";

import { Array, Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";

import { Lockup } from "../components/Mark.js";
import { buttonClass } from "../ui/Button.js";
import { Copy } from "./copy.js";
import { Backdrop } from "./park/Backdrop.js";
import { ParkPicker } from "./ParkPicker.js";
import { VisitDemo } from "./VisitDemo.js";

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

const StepPictures = {
  park: (h: H) => ParkPicker(h),
  visit: (h: H) => VisitDemo(h, { key: "visit" }),
};

const Step = (h: H, step: (typeof Copy.steps.items)[number]) =>
  h.li.class("step").children(
    // A picture of the app, not controls: the words beside it say the same thing.
    h.div.class("step__picture").attrs({ inert: "", "aria-hidden": "true" }).children(StepPictures[step.picture](h)),
    h.h3.class("step__title").children(step.title),
    h.p.class("step__detail").children(step.detail),
  );

export const Landing = Html.component({
  name: "Landing",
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
        h.p.class("masthead__note").attr("data-backdrop", "words").children(Copy.hero.note),
      ),
      h.main.children(
        h.section.class("hero").children(
          Backdrop(h, "park"),
          h.div.class("hero__inner wrap").children(
            h.div.class("hero__layout").children(
              h.div.class("hero__words").attr("data-backdrop", "words").children(
                h.h1.class("display").children(HeadingLines(h, Copy.hero.title)),
                h.p.class("hero__lead").children(Copy.hero.lead),
                h.a
                  .class(buttonClass({ variant: "secondary", size: "lg" }))
                  .attr("href", ENTRY_HREF)
                  .on("click", LandingMessage.FollowedEntryLink())
                  .children(h.span.children(Copy.hero.action)),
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
            h.h2.class("steps__title").attrs({ id: STEPS_TITLE_ID }).children(HeadingLines(h, Copy.steps.title)),
            h.ol.class("steps__list").children(
              ...Array.map(Copy.steps.items, (step) => Step(h, step)),
            ),
          ),
      ),
      h.footer.class("footer").children(
        Backdrop(h, "sky"),
        h.div.class("footer__inner wrap").children(
          h.div.attr("data-backdrop", "words").children(Lockup(h)),
          h.p.attr("data-backdrop", "words").children(Copy.footer),
        ),
      ),
    ),
});
