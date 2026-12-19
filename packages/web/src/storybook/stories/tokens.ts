import { Array, String as Str } from "effect";

import { Hero, Note, Section, Specimen } from "../docs.js";
import type { H } from "../model.js";

const swatches = (h: H, tokens: readonly string[]) =>
  h.div.class("swatches").children(
    Array.map(tokens, (token) =>
      h.div
        .class("swatch")
        .key(token)
        .children(
          h.div.class("swatch__chip").style({ background: `var(${token})` }),
          h.div.class("swatch__meta").children(
            h.span.class("swatch__name").children(Str.replace(token, /^--(color-)?/, "")),
            h.span.class("swatch__val").children(token),
          ),
        ),
    ),
  );

/** A colour ramp drawn from its CSS tokens, labelled with each step's hex. */
const ramp = (h: H, name: string, prefix: string, steps: readonly (readonly [string, string])[]) =>
  h.div.class("ramp").children(
    h.span.class("ramp__name").children(name),
    h.div.class("ramp__steps").children(
      Array.map(steps, ([step, hex]) =>
        h.div
          .class("ramp__step")
          .key(step)
          .children(
            h.span.class("ramp__chip").style({ background: `var(--${prefix}-${Str.split(step, " ")[0]})` }),
            h.span.class("ramp__label").children(step),
            h.span.class("ramp__hex tabular").children(hex),
          ),
      ),
    ),
  );

const scaleRow = (h: H, token: string, value: string) =>
  h.tr.key(token).children(
    h.td.style({ width: "120px" }).children(h.code.children(token)),
    h.td.class("tabular muted").style({ width: "60px" }).children(value),
    h.td.children(
      h.span.style({
        display: "block",
        height: "12px",
        borderRadius: "3px",
        background: "var(--color-brand)",
        width: `var(${token})`,
      }),
    ),
  );

const typeScale = [
  ["--text-4xl", "40 / 44", "800", "Griggs Park"],
  ["--text-3xl", "30 / 36", "750", "Griggs Park"],
  ["--text-2xl", "23 / 26", "750", "Griggs Park · page title"],
  ["--text-xl", "21 / 26", "750", "Griggs Park · sheet title"],
  ["--text-lg", "15 / 24", "400", "Neighborhood park with an off-leash area."],
  ["--text-md", "14 / 22", "650", "6:00 pm · Today · 3 Griggs Rd, Brookline"],
  ["--text-sm", "13 / 18", "400", "4 dogs · Maya R. · Open"],
  ["--text-xs", "12 / 16", "600", "Join · Going · +3"],
] as const;

const radii = [
  ["--radius-xs", "4px · day arrows"],
  ["--radius-sm", "5px · dog tiles"],
  ["--radius-md", "6px · buttons"],
  ["--radius-lg", "10px · popovers, cards"],
  ["--radius-xl", "14px · device frame"],
] as const;

const depth = [
  ["--el-control", "Join, day arrows", "--radius-lg", "--color-surface"],
  ["--el-pressed", "a control, pressed", "--radius-lg", "--color-surface"],
  ["--el-tile", "a dog tile", "--radius-sm", "--color-surface"],
  ["--el-card", "cards", "--radius-lg", "--color-surface"],
  ["--el-float", "the who’s-going popover", "--radius-lg", "--color-surface"],
  ["--el-header", "header over the list", "--radius-lg", "--color-bg"],
] as const;

const spacing = [
  ["0-5", 2], ["1", 4], ["1-5", 6], ["2", 8], ["2-5", 10], ["3", 12], ["3-5", 14], ["4", 16],
  ["4-5", 18], ["5", 20], ["5-5", 22], ["6", 24], ["8", 32], ["10", 40], ["12", 48],
] as const;

const motion = [
  ["--dur-hover", "140ms", "Overlays and shadows on hover and press"],
  ["--dur-fast", "140ms", "Popover in and out"],
  ["--dur-base", "200ms", "The Now pill showing"],
  ["--dur-sheet", "280ms", "The About sheet rising"],
  ["--dur-step", "2.2s", "One paw print pressing in (420ms apart)"],
  ["--ease-out", "cubic-bezier(.2,.8,.2,1)", "Everything that enters, leaves or settles"],
] as const;

export const TokensStory = (h: H) => [
  Hero(h, {
    eyebrow: "Foundations",
    title: "Tokens",
    lead: "Every value lives in src/styles/tokens.css as a CSS custom property. Primitives feed semantic tokens (what a value is for); components only read semantic tokens, and dark mode re-points them.",
  }),
  Section(
    h,
    {
      title: "Colour",
      description: "Cobalt is the one brand colour: filled buttons, the Now pill, focus, friends’ names. Coral means “now” and nothing else. Every neutral is the Tailwind / shadcn gray scale, on a gray-50 page.",
    },
    Specimen(
      h,
      { layout: "stack" },
      ramp(h, "Cobalt", "cobalt", [
        ["50", "#EEF2FA"], ["100", "#DFE6F6"], ["200", "#BFCDEC"], ["300", "#93A9DD"],
        ["400", "#6083CC"], ["500 · brand", "#3057B7"], ["600", "#29499A"], ["700", "#213B7C"],
      ]),
      ramp(h, "Coral", "coral", [["100", "#FCE6E2"], ["400", "#F07E6F"], ["500 · now", "#E5604F"]]),
      ramp(h, "Gray", "gray", [
        ["50 · page", "#F9FAFB"], ["100", "#F3F4F6"], ["200", "#E5E7EB"], ["300", "#D1D5DB"], ["400", "#9CA3AF"],
        ["500", "#6B7280"], ["600", "#4B5563"], ["700", "#374151"], ["800", "#1F2937"], ["900 · ink", "#111827"],
      ]),
    ),
  ),
  Section(
    h,
    { title: "Semantic colour", description: "What components actually use. These change with the theme." },
    swatches(h, [
      "--color-bg",
      "--color-surface",
      "--color-surface-sunken",
      "--color-text",
      "--color-text-muted",
      "--color-text-soft",
      "--color-text-subtle",
      "--color-divider",
      "--color-border-strong",
      "--color-brand",
      "--color-brand-soft",
      "--color-brand-text",
      "--color-focus",
      "--color-now",
      "--color-trail",
      "--color-warning",
      "--color-danger",
    ]),
  ),
  Section(
    h,
    {
      title: "Depth",
      description: "A subtle, physical feel, from Cloudflare Kumo and OpenCode’s v2 tokens. Hover the specimens: overlays, not new colours.",
    },
    h.ul.class("notes").children(
      Note(h, "check", h.b.children("Edges are hairline rings"), " made of shadow (0.5px, ~13% ink), not grey borders, so they sit on any background."),
      Note(h, "check", h.b.children("Elevation is a ring plus a tight drop"), " (1px down, 1.5px blur). Only floating things get a big soft shadow."),
      Note(h, "check", h.b.children("Filled buttons are lit from above"), ": a lighter top, a 1px inner highlight, a faint inner shade and a darker ring, all mixed from one colour."),
      Note(h, "check", h.b.children("Hover and press are ink overlays"), " (4%). Pressing drops the shadow for an inner one: the control sinks, it never scales."),
      Note(h, "check", h.b.children("Past things lie flat"), ": no lift on anything you can’t act on."),
    ),
    Specimen(
      h,
      { layout: "row" },
      Array.map(depth, ([token, caption, radius, surface]) =>
        h.div
          .key(token)
          .style({ display: "grid", gap: "10px", justifyItems: "center" })
          .children(
            h.span.style({
              width: "112px",
              height: "64px",
              borderRadius: `var(${radius})`,
              background: `var(${surface})`,
              boxShadow: `var(${token})`,
            }),
            h.code.children(token),
            h.span.class("caption").children(caption),
          ),
      ),
    ),
  ),
  Section(
    h,
    { title: "Type scale", description: "Bricolage Grotesque throughout (optical sizes 12–96, weights 400–800), the wordmark included (800)." },
    Specimen(
      h,
      {},
      h.table.class("token-table").children(
        h.thead.children(h.tr.children(h.th.children("Token"), h.th.children("Size / leading"), h.th.children("Sample"))),
        h.tbody.children(
          Array.map(typeScale, ([token, size, weight, sample]) =>
            h.tr.key(token).children(
              h.td.children(h.code.children(token)),
              h.td.class("tabular muted").children(size),
              h.td
                .style({ fontSize: `var(${token})`, lineHeight: `var(${Str.replace(token, "text", "leading")})`, fontWeight: weight })
                .children(sample),
            ),
          ),
        ),
      ),
    ),
  ),
  Section(
    h,
    { title: "Spacing", description: "4px base. The page’s side margin is 18px (--page-x); a slot row insets its contents 8px more." },
    Specimen(
      h,
      {},
      h.table.class("token-table").children(
        h.tbody.children(
          Array.map(spacing, ([step, px]) => scaleRow(h, `--space-${step}`, `${String(px)}px`)),
        ),
      ),
    ),
  ),
  Section(
    h,
    { title: "Radius", description: "Minimal: 4–6px on everything you touch, 10px on surfaces that float. Nothing is a pill." },
    Specimen(
      h,
      { layout: "row" },
      Array.map(radii, ([token, caption]) =>
        h.div
          .key(token)
          .style({ display: "grid", gap: "8px", justifyItems: "center" })
          .children(
            h.span.style({
              width: "72px",
              height: "72px",
              background: "var(--color-surface)",
              boxShadow: "var(--el-card)",
              borderRadius: `var(${token})`,
            }),
            h.code.children(token),
            h.span.class("caption").children(caption),
          ),
      ),
    ),
  ),
  Section(
    h,
    { title: "Motion", description: "Short, ease-out, no bounce. With reduced motion, the paw trail stops walking and the sheet speeds up." },
    Specimen(
      h,
      {},
      h.table.class("token-table").children(
        h.thead.children(h.tr.children(h.th.children("Token"), h.th.children("Value"), h.th.children("Used for"))),
        h.tbody.children(
          Array.map(motion, ([token, value, use]) =>
            h.tr.key(token).children(
              h.td.children(h.code.children(token)),
              h.td.class("tabular").children(value),
              h.td.class("muted").children(use),
            ),
          ),
        ),
      ),
    ),
  ),
];
