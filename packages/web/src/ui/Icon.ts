import { Record } from "effect";
import type { Html } from "effect/ui/html";

const Icons = {
  plus: <M>(h: Html.H<M>) => [
    h.path.attr("d", "M12 5v14M5 12h14"),
  ],
  check: <M>(h: Html.H<M>) => [
    h.path.attr("d", "M5 12.5l4.5 4.5L19 7.5"),
  ],
  x: <M>(h: Html.H<M>) => [
    h.path.attr("d", "M6.5 6.5l11 11M17.5 6.5l-11 11"),
  ],
  profile: <M>(h: Html.H<M>) => [
    h.circle.attrs({ cx: "12", cy: "8", r: "4" }),
    h.path.attr("d", "M4.5 20.5c0-3.6 3.4-6 7.5-6s7.5 2.4 7.5 6"),
  ],
  home: <M>(h: Html.H<M>) => [
    h.path.attr("d", "M4 10.5L12 4l8 6.5M6 9.5V20h12V9.5M10 20v-5h4v5"),
  ],
  signOut: <M>(h: Html.H<M>) => [
    h.path.attr("d", "M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5M10 12h11m-4-4 4 4-4 4"),
  ],
  chevronDown: <M>(h: Html.H<M>) => [
    h.path.attr("d", "M6.5 9.5l5.5 5.5 5.5-5.5"),
  ],
  chevronLeft: <M>(h: Html.H<M>) => [
    h.path.attr("d", "M14.5 6l-6 6 6 6"),
  ],
  chevronRight: <M>(h: Html.H<M>) => [
    h.path.attr("d", "M9.5 6l6 6-6 6"),
  ],
  search: <M>(h: Html.H<M>) => [
    h.circle.attrs({ cx: "11", cy: "11", r: "6.5" }),
    h.path.attr("d", "M16 16l4 4"),
  ],
  mapPin: <M>(h: Html.H<M>) => [
    h.path.attr("d", "M12 21.5s-7-6.3-7-11.8a7 7 0 0 1 14 0c0 5.5-7 11.8-7 11.8z"),
    h.circle.attrs({ cx: "12", cy: "9.7", r: "2.6" }),
  ],
  clock: <M>(h: Html.H<M>) => [
    h.circle.attrs({ cx: "12", cy: "12", r: "9" }),
    h.path.attr("d", "M12 7.5V12l3 2"),
  ],
  sun: <M>(h: Html.H<M>) => [
    h.circle.attrs({ cx: "12", cy: "12", r: "4" }),
    h.path.attr("d", "M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"),
  ],
  moon: <M>(h: Html.H<M>) => [
    h.path.attr("d", "M20 14.6A8.2 8.2 0 0 1 9.4 4a8.2 8.2 0 1 0 10.6 10.6z"),
  ],
  fence: <M>(h: Html.H<M>) => [
    h.path.attr("d", "M5 21V8l2-3 2 3v13M15 21V8l2-3 2 3v13M3 11h18M3 17h18"),
  ],
  droplet: <M>(h: Html.H<M>) => [
    h.path.attr("d", "M12 3.2s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11z"),
    h.path.attr("d", "M9.2 14.8a2.9 2.9 0 0 0 2.6 2.7"),
  ],
  tree: <M>(h: Html.H<M>) => [
    h.path.attr("d", "M12 21.5v-6"),
    h.path.attr("d", "M12 15.5c-4.1 0-7-2.6-7-6.1a7 7 0 0 1 14 0c0 3.5-2.9 6.1-7 6.1z"),
  ],
  bench: <M>(h: Html.H<M>) => [
    h.path.attr("d", "M4 10.5h16M5.5 10.5V7h13v3.5M6 10.5V19M18 10.5V19M3.5 14.5h17"),
  ],
  busy: <M>(h: Html.H<M>) => [
    h.path.attr("d", "M5 20v-6M10 20V8M15 20v-9M20 20v-4"),
  ],
  calendar: <M>(h: Html.H<M>) => [
    h.rect.attrs({ x: "3.5", y: "5", width: "17", height: "15.5", rx: "3.5" }),
    h.path.attr("d", "M3.5 10h17M8 3v4M16 3v4"),
  ],
  locate: <M>(h: Html.H<M>) => [
    h.circle.attrs({ cx: "12", cy: "12", r: "7" }),
    h.circle.attrs({ cx: "12", cy: "12", r: "2.2", fill: "currentColor", stroke: "none" }),
    h.path.attr("d", "M12 2v3M12 19v3M2 12h3M19 12h3"),
  ],
  sliders: <M>(h: Html.H<M>) => [
    h.path.attr("d", "M4 7h9M17 7h3M4 17h3M11 17h9"),
    h.circle.attrs({ cx: "15", cy: "7", r: "2" }),
    h.circle.attrs({ cx: "9", cy: "17", r: "2" }),
  ],
  info: <M>(h: Html.H<M>) => [
    h.circle.attrs({ cx: "12", cy: "12", r: "9" }),
    h.path.attr("d", "M12 11v5.5M12 7.8v.1"),
  ],
  alert: <M>(h: Html.H<M>) => [
    h.circle.attrs({ cx: "12", cy: "12", r: "9" }),
    h.path.attr("d", "M12 7.5v5.5M12 16.2v.1"),
  ],
  arrow: <M>(h: Html.H<M>) => [
    h.path.attr("d", "M7 17L17 7M9 7h8v8"),
  ],
  arrowUp: <M>(h: Html.H<M>) => [
    h.path.attr("d", "M12 19V5M6 11l6-6 6 6"),
  ],
  arrowDown: <M>(h: Html.H<M>) => [
    h.path.attr("d", "M12 5v14M6 13l6 6 6-6"),
  ],
  leash: <M>(h: Html.H<M>) => [
    h.path.attr("d", "M7 20.5c0-6 1.5-9 3.5-11.5S15 4 17.5 4.5c2 .4 2.3 2.6 1.2 4.2C17 11 13 12.5 10.5 12"),
    h.circle.attrs({ cx: "6.5", cy: "20.5", r: "1.6" }),
  ],
  star: <M>(h: Html.H<M>) => [
    h.path.attr("d", "M12 2.5l3 6.2 6.8 1-4.9 4.8 1.2 6.8-6.1-3.2-6.1 3.2 1.2-6.8-4.9-4.8 6.8-1z"),
  ],
  sparkle: <M>(h: Html.H<M>) => [
    h.path.attr("d", "M12 3.5l1.8 5.2 5.2 1.8-5.2 1.8L12 17.5l-1.8-5.2L5 10.5l5.2-1.8z"),
    h.path.attr("d", "M19 16.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"),
  ],
  share: <M>(h: Html.H<M>) => [
    h.path.attr("d", "M12 15V4M7.5 8.5L12 4l4.5 4.5M5 13v5.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V13"),
  ],
  more: <M>(h: Html.H<M>) => [
    h.path.attrs({ d: "M5.5 12h.01M12 12h.01M18.5 12h.01", "stroke-width": "3" }),
  ],
  dot: <M>(h: Html.H<M>) => [
    h.circle.attrs({ cx: "12", cy: "12", r: "3", fill: "currentColor", stroke: "none" }),
  ],
  sunrise: <M>(h: Html.H<M>) => [
    h.path.attr("d", "M4 18h16M7 18a5 5 0 0 1 10 0M12 4v4M5.5 10.5l1.4 1.4M18.5 10.5l-1.4 1.4M2.5 21h19"),
  ],
  printer: <M>(h: Html.H<M>) => [
    h.path.attr("d", "M7 9V3.5h10V9M7 17H5a1.5 1.5 0 0 1-1.5-1.5v-5A1.5 1.5 0 0 1 5 9h14a1.5 1.5 0 0 1 1.5 1.5v5A1.5 1.5 0 0 1 19 17h-2M7 14h10v6.5H7z"),
  ],
  trash: <M>(h: Html.H<M>) => [
    h.path.attr("d", "M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"),
  ],
  paw: <M>(h: Html.H<M>) => [
    h.g.attrs({ fill: "currentColor", stroke: "none" }).children(
      h.ellipse.attrs({ cx: "6.2", cy: "10.4", rx: "1.9", ry: "2.3", transform: "rotate(-18 6.2 10.4)" }),
      h.ellipse.attrs({ cx: "9.8", cy: "6.2", rx: "1.9", ry: "2.4", transform: "rotate(-6 9.8 6.2)" }),
      h.ellipse.attrs({ cx: "14.2", cy: "6.2", rx: "1.9", ry: "2.4", transform: "rotate(6 14.2 6.2)" }),
      h.ellipse.attrs({ cx: "17.8", cy: "10.4", rx: "1.9", ry: "2.3", transform: "rotate(18 17.8 10.4)" }),
      h.path.attr("d", "M12 11.6c-2.9 0-5.4 3.4-5.4 5.8 0 1.7 1.2 2.6 2.7 2.6 1.1 0 1.8-.6 2.7-.6s1.6.6 2.7.6c1.5 0 2.7-.9 2.7-2.6 0-2.4-2.5-5.8-5.4-5.8z"),
    ),
  ],
};

export type IconName = keyof typeof Icons;
export const iconNames = Record.keys(Icons);

export const IconSvg = <M>(h: Html.H<M>, name: IconName) =>
  h.svg
    .attrs({
      viewBox: "0 0 24 24",
      width: "24",
      height: "24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.75",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    })
    .children(Icons[name](h));

/** A decorative icon in a reserved box. Label the control it sits in. */
export const Icon = <M>(h: Html.H<M>, name: IconName) =>
  h.i
    .attrs({ "data-icon": name, "aria-hidden": "true" })
    .children(IconSvg(h, name));
