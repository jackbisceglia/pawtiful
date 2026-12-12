# Pawtiful design system (static)

Design-ideation workspace: tokens, components, and a park-page prototype in plain HTML, CSS and JS. There's no build step. Open `index.html` (or `park.html`) directly in a browser. Nothing here is imported by `packages/*` yet; it gets ported to `packages/web` (Effect UI) later.

## Files

| File | What it is |
| --- | --- |
| `tokens.css` | Every design token as a CSS custom property: primitives, semantic layer, dark theme, reduced-motion overrides |
| `components.css` | Component styles. Reads semantic tokens only |
| `pawtiful.js` | Small runtime: icons, logo mark, Guest avatars, theme toggle, tooltip, popover, dialog, toast, segmented control |
| `data.js` | Fake `User`/`Guest`/`Location` data; `?data=worst` swaps in a worst-case fixture |
| `park.html` / `park.css` / `park.js` | Park page prototype: calendar-first, 30-minute start times. A compact banner, one line of facts, then a sticky day strip and the day's `Event` timeline (page-scrolled for iOS). About and "Your visits" open as sheets. |
| `*.html` (others) | One docs page per component, with every variant and state |
| `docs.css` / `docs.js` | Docs chrome (nav, state matrices), not product styles |
| `assets/mark.svg`, `assets/brand.js` | Leash-"p" mark generated from `tools/logo` |

## Locked decisions (for the port to `packages/web`)

- Palette: **Petrol + Tangerine** on the shared cool-neutral surfaces. The other palettes stay in `tokens.css` for comparison only.
- Shape: 12px cards and sections, 10px buttons (`--radius-control`); chips, badges and avatars stay round.
- Type: Plus Jakarta Sans for UI, Nunito 900 only in the wordmark.
- Park page: compact banner with the name overlaid, one facts line, then the calendar. Day header is `‹ Today Sat, Dec 12 ›` with a small month calendar on the date. Visits start on the hour or half hour. The floating Now button centres the current time in the calendar area; on other days a Today button returns. About and Your visits are sheets; toasts (Undo) work inside sheets.

Screenshots of this v1 live in [`screenshots/v1/`](screenshots/v1/).

## Next steps

When app work starts in `packages/web`, the first step is a dev-only `/storybook` route (a plain page, not the Storybook tool): a sidebar of components, every state of each from this design system, and a theme/palette picker. It becomes the place to iterate on components and build mockups in the real stack, replacing these static pages over time.

## Palette and theme

Seven palettes share every component, switched with the palette menu in the docs sidebar or the park page header. Each is a primary plus one contrasting accent; the accent is "now" (now line, "there now", toast icon, the logo's clip). All but Forest share one set of cool near-neutral surfaces.

- **Petrol + Tangerine** (chosen, default) `#0C4A5C` / `#E8651E`
- **Ink + Persimmon** `#1F2A44` / `#E5542A`
- **Cobalt + Coral** `#2B45D4` / `#EB4E3D`
- **Plum + Marigold** `#4A2366` / `#C27A00`
- **Rose + Teal** `#A3174F` / `#0E8A87`
- **Berry + Pink**: the logo asset's berry `#7A2448`, lavender `#F2F0FF` and leash-clip pink
- **Forest + Clay**: the original prototype's green `#01542A` on cream `#FAEFDF`

The palette is `data-palette` on `<html>`, which re-points the semantic tokens in `tokens.css`; components don't change. The demo is light unless you pick dark, and it ignores the OS setting. Both choices persist across pages and reloads, in localStorage with `window.name` as a fallback when storage is blocked on `file://`. Palettes: `ink`, `cobalt`, `petrol`, `plum`, `rose`, `berry`, `forest` (press `[` / `]` on any page to cycle). Any page also accepts `?palette=<id>` and `?theme=light|dark`.

## Prototype URL params

- `park.html?park=loc_larkspur`: pick a Location (there's no switcher on the page; a park list page will own navigation)
- `park.html?now=17:05`: pretend it's 5:05 PM today
- `park.html?days=compact|cards|strip`: day-picker style (compact, the default, is "‹ Today Sat, Dec 12 ›" with a small calendar on the date) (also in the park page's prototype-options menu, the sliders icon, along with colours)
- `park.html?data=worst`: long names, a missing photo, a crowded slot, counts of 1

## Regenerating the mark

```sh
cd tools/logo
node -e 'require("./presets.js"); require("./logo.js");
  const r = PawLogo.build({...PawPresets.ORIGINAL}, {mode:"icon", transparent:true,
    colors:{mark:"currentColor", hardware:"currentColor", accent:"currentColor"}});
  /* then swap fill/stroke="currentColor" on the buckle and clip for
     style="fill|stroke:var(--mark-hardware, currentColor)" */
  require("fs").writeFileSync("../design-system/assets/mark.svg", r.svg);'
cd ../design-system/assets
node -e 'const s=require("fs").readFileSync("mark.svg","utf8");
  const vb=s.match(/viewBox="([^"]+)"/)[1], body=s.replace(/^<svg[^>]*>/,"").replace(/<\/svg>$/,"");
  require("fs").writeFileSync("brand.js","window.PAW_MARK = "+JSON.stringify({viewBox:vb, body})+";\n");'
```

## Notes for integration

- The `Nunito Fallback` `@font-face` metrics are approximate. Regenerate them with fontaine or Capsize from the shipped font file.
- Native `<dialog>`, the popover positioning, and the toast follow the behaviour of Base UI and Sonner, but don't depend on them. Pick the real primitives when porting.
- Visits are in memory only and are lost on reload.
