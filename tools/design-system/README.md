# Pawtiful design system (static)

Design-ideation workspace: tokens, components, and a park-page prototype in plain HTML, CSS and JS. There's no build step. Open `index.html` (or `park.html`) directly in a browser. Nothing here is imported by `packages/*` yet; it gets ported to `packages/web` (Effect UI) later.

## Files

| File | What it is |
| --- | --- |
| `tokens.css` | Every design token as a CSS custom property: primitives, semantic layer, dark theme, reduced-motion overrides |
| `components.css` | Component styles. Reads semantic tokens only |
| `pawtiful.js` | Small runtime: icons, logo mark, Guest avatars, theme toggle, tooltip, popover, dialog, toast, segmented control |
| `data.js` | Fake `User`/`Guest`/`Location` data; `?data=worst` swaps in a worst-case fixture |
| `park.html` / `park.css` / `park.js` | Park page prototype: one `Location`'s day schedule |
| `*.html` (others) | One docs page per component, with every variant and state |
| `docs.css` / `docs.js` | Docs chrome (nav, state matrices), not product styles |
| `assets/mark.svg`, `assets/brand.js` | Leash-"p" mark generated from `tools/logo` |

## Prototype URL params

- `park.html?park=loc_larkspur`: pick a Location (the select updates this too)
- `park.html?now=17:05`: pretend it's 5:05 PM today
- `park.html?data=worst`: long names, a missing photo, a crowded slot, counts of 1

## Regenerating the mark

```sh
cd tools/logo
node -e 'require("./presets.js"); require("./logo.js");
  const r = PawLogo.build({...PawPresets.ORIGINAL}, {mode:"icon", transparent:true,
    colors:{mark:"currentColor", hardware:"currentColor", accent:"currentColor"}});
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
