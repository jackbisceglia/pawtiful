import { Array, Schema } from "effect";
import { UiSchema, type View } from "effect/ui";
import { Html, HtmlCommand, HtmlHead } from "effect/ui/html";

import { buttonClass } from "../../../ui/Button.js";
import { Lockup } from "../../../ui/Mark.js";
import { Routes } from "../../index.js";
import { Backdrop } from "./art/backdrop.component.js";
import { layouts } from "./art/scene.js";
import { ParkPicker, VisitDemo } from "./demo/walkthrough.component.js";

// Without a preload the browser waits for CSS before requesting the hero image.
const frames = import.meta.glob<string>("../../../../generated/landing/hero-*.webp", {
  eager: true,
  import: "default",
  query: "?url&no-inline",
});
const preloads = Array.flatMap(layouts, ([min, width], index) => {
  const href = frames[`../../../../generated/landing/hero-${String(width)}.webp`];
  if (href === undefined) return [];

  const next = layouts[index + 1];
  const media = next ? `(${String(min)}px <= width < ${String(next[0])}px)` : `(min-width: ${String(min)}px)`;
  const attributes = { rel: "preload", as: "image", href, media, fetchpriority: "high" };

  return [HtmlHead.link(attributes)];
});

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
  head: () => preloads,
  update: {
    // The router scrolls to an in-page link but leaves focus behind, so the next Tab would jump back up.
    FollowedEntryLink: ($) =>
      $.run(HtmlCommand.focus(Entry, () => LandingMessage.FocusedEntry(), { preventScroll: true })),
    FocusedEntry: ($) => $.model,
  },
  view: (h) =>
    h.div.class("landing").children(
      h.header.class("masthead wrap").children(
        h.a.attrs({ href: "/", "aria-label": "Pawtiful" }).class("masthead__home").children(Lockup(h)),
        h.a
          .class("masthead__sign-in btn--sky", buttonClass({ variant: "secondary" }))
          .attrs({
            href: Routes.SignIn.href(),
            "aria-haspopup": "dialog",
            "data-final-focus": "auth-dialog",
          })
          .children("Sign in"),
      ),
      h.main.children(
        h.section.class("hero").children(
          Backdrop(h),
          h.div.class("hero__inner wrap").children(
            h.div.class("hero__layout").children(
              h.div.class("hero__words").children(
                h.h1.class("display").children(HeadingLines(h, ["The dog park is better", "with company."])),
                h.p
                  .class("hero__lead")
                  .children("Pick a time, bring your\u00a0dog, and see some friends."),
                h.a
                  .class("btn--sky", buttonClass({ variant: "secondary", size: "lg" }))
                  .attr("href", ENTRY_HREF)
                  .on("click", LandingMessage.FollowedEntryLink())
                  .children(h.span.children("See how it works")),
              ),
              h.div.class("hero__dogs"),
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
                picture: VisitDemo(h, {}),
              }),
            ),
          ),
      ),
      h.footer.class("footer").children(
        Backdrop(h),
        h.div.class("footer__inner wrap").children(
          h.div.children(Lockup(h)),
          h.p.children("© 2026"),
        ),
      ),
    ),
});
