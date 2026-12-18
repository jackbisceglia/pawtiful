import { Hero, Section, Specimen } from "../docs.js";
import { palettes, type PaletteId } from "../palettes.js";
import { type H, Message } from "../model.js";

const swatches = (h: H, tokens: readonly string[]) =>
  h.div.class("swatches").children(
    tokens.map((token) =>
      h.div
        .class("swatch")
        .key(token)
        .children(
          h.div.class("swatch__chip").style({ background: `var(${token})` }),
          h.div.class("swatch__meta").children(
            h.span.class("swatch__name").children(token.replace(/^--(color-)?/, "")),
            h.span.class("swatch__val").children(token),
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
        background: "var(--color-brand-text)",
        width: `var(${token})`,
      }),
    ),
  );

const typeScale = [
  ["--text-4xl", "48 / 52", "800", "Griggs Park"],
  ["--text-3xl", "36 / 42", "700", "Griggs Park"],
  ["--text-2xl", "28 / 34", "700", "Today’s schedule"],
  ["--text-xl", "22 / 28", "700", "About Griggs Park"],
  ["--text-lg", "18 / 26", "600", "12 dogs visiting today"],
  ["--text-md", "16 / 24", "400", "Birdie and William are going at 5:00 PM."],
  ["--text-sm", "14 / 20", "600", "Join · Details · 3 dogs"],
  ["--text-xs", "12 / 16", "600", "TODAY · CAPTION"],
] as const;

const radii = [
  ["--radius-xs", "4px"],
  ["--radius-sm", "6px"],
  ["--radius-md", "8px"],
  ["--radius-lg", "12px · cards"],
  ["--radius-xl", "16px · sheets"],
  ["--radius-control", "10px · buttons"],
  ["--radius-pill", "999px · chips, avatars"],
] as const;

const shadows = [
  ["--shadow-1", "buttons, inputs"],
  ["--shadow-1-hover", "button hover"],
  ["--shadow-2", "cards"],
  ["--shadow-2-hover", "card hover"],
  ["--shadow-3", "popovers, toasts"],
  ["--shadow-4", "modals"],
] as const;

const motion = [
  ["--dur-press", "140ms", "Button / chip press scale"],
  ["--dur-hover", "160ms", "Hover colour, shadow fade"],
  ["--dur-fast", "180ms", "Tooltip, popover, label crossfade"],
  ["--dur-base", "220ms", "Segmented indicator, row state"],
  ["--dur-modal", "280ms", "Centred modal"],
  ["--dur-sheet", "420ms", "Bottom sheet (drawer curve)"],
  ["--dur-toast", "400ms", "Toast (Sonner’s ease)"],
  ["--press-scale", "0.97", ":active scale (1 when reduced)"],
  ["--enter-scale", "0.96", "Popover / modal start scale (1 when reduced)"],
] as const;

export const tokensStory = (h: H, palette: PaletteId) => [
  Hero(h, {
    eyebrow: "Foundations",
    title: "Tokens",
    lead: "Every value lives in src/styles/tokens.css as a CSS custom property. Primitives feed semantic tokens (what a value is for); components only read semantic tokens, and dark mode and the palettes re-point them.",
  }),
  Section(
    h,
    {
      title: "Palettes",
      description: "A primary plus one contrasting accent, which drives “now”. Petrol + Tangerine is the app’s; the others exist only here, for comparison. Click one, use the sidebar menu, or press [ and ] to cycle.",
    },
    h.div.class("pal-grid").children(
      palettes.map((p) =>
        h.button
          .class("card card--interactive pal-card")
          .key(p.id)
          .attrs({ type: "button", "aria-pressed": p.id === palette ? "true" : "false" })
          .on("click", Message.PickedPalette({ palette: p.id }))
          .children(
            h.span.class("pal-card__chips").children(
              h.span.style({ background: p.colors[0] }),
              h.span.style({ background: p.colors[1] }),
            ),
            h.span.class("pal-card__body").children(
              h.span.class("pal-card__name").children(
                `${p.label} `,
                h.span.class("muted").children(`+ ${p.accent}`),
                "note" in p && " ",
                "note" in p && h.span.class("badge badge--brand").children(p.note),
              ),
              h.span.class("pal-card__desc").children(p.description),
              h.span.class("pal-card__hex tabular").children(p.colors.join(" · ")),
            ),
          ),
      ),
    ),
  ),
  Section(
    h,
    { title: "Semantic colour", description: "What components actually use. These change with the theme and the palette." },
    swatches(h, [
      "--color-bg",
      "--color-surface",
      "--color-surface-raised",
      "--color-surface-sunken",
      "--color-text",
      "--color-text-muted",
      "--color-text-subtle",
      "--color-brand",
      "--color-on-brand",
      "--color-brand-soft",
      "--color-brand-text",
      "--color-pill",
      "--color-pill-text",
      "--color-pill-text-hover",
      "--color-focus",
      "--color-now",
      "--color-success",
      "--color-warning",
      "--color-danger",
      "--color-info",
    ]),
  ),
  Section(
    h,
    { title: "Type scale", description: "Plus Jakarta Sans for the interface; the wordmark alone stays in Nunito 900. Line heights sit on a 4px grid." },
    Specimen(
      h,
      {},
      h.table.class("token-table").children(
        h.thead.children(h.tr.children(h.th.children("Token"), h.th.children("Size / leading"), h.th.children("Sample"))),
        h.tbody.children(
          typeScale.map(([token, size, weight, sample]) =>
            h.tr.key(token).children(
              h.td.children(h.code.children(token)),
              h.td.class("tabular muted").children(size),
              h.td
                .style({ fontSize: `var(${token})`, lineHeight: `var(${token.replace("text", "leading")})`, fontWeight: weight })
                .children(sample),
            ),
          ),
        ),
      ),
    ),
  ),
  Section(
    h,
    { title: "Spacing", description: "4px base. Use the steps; don’t invent values." },
    Specimen(
      h,
      {},
      h.table.class("token-table").children(
        h.tbody.children(
          ([["1", 4], ["2", 8], ["3", 12], ["4", 16], ["5", 20], ["6", 24], ["8", 32], ["10", 40], ["12", 48], ["16", 64], ["20", 80]] as const).map(
            ([step, px]) => scaleRow(h, `--space-${step}`, `${String(px)}px`),
          ),
        ),
      ),
    ),
  ),
  Section(
    h,
    { title: "Radius", description: "Containers stay crisp; buttons are 10px rounded rectangles; chips, badges and avatars go fully round." },
    Specimen(
      h,
      { layout: "row" },
      radii.map(([token, caption]) =>
        h.div
          .key(token)
          .style({ display: "grid", gap: "8px", justifyItems: "center" })
          .children(
            h.span.style({
              width: "72px",
              height: "72px",
              background: "var(--color-brand-soft)",
              border: "1.5px solid var(--color-brand-text)",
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
    { title: "Elevation", description: "A tight contact shadow plus a soft ambient one. -hover levels fade in on a pseudo-element. In dark mode a hairline inner edge replaces what shadows can’t show." },
    Specimen(
      h,
      { tint: true, layout: "row" },
      shadows.map(([token, caption]) =>
        h.div
          .key(token)
          .style({ display: "grid", gap: "10px", justifyItems: "center" })
          .children(
            h.span.style({
              width: "120px",
              height: "80px",
              borderRadius: "var(--radius-lg)",
              background: "var(--color-surface)",
              boxShadow: `var(${token}), var(--shadow-inset-edge)`,
            }),
            h.code.children(token),
            h.span.class("caption").children(caption),
          ),
      ),
    ),
  ),
  Section(
    h,
    { title: "Motion", description: "ease-out to enter or leave, ease-in-out to move on screen, plain ease for hover colour, never ease-in. With reduced motion, scale and distance go to zero and only fades stay." },
    Specimen(
      h,
      {},
      h.table.class("token-table").children(
        h.thead.children(h.tr.children(h.th.children("Token"), h.th.children("Value"), h.th.children("Used for"))),
        h.tbody.children(
          motion.map(([token, value, use]) =>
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
