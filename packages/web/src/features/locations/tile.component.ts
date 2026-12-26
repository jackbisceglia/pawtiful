import { Match } from "effect";
import type { Html } from "effect/ui/html";

import type { LocationArt } from "../../lib/locations/preview.js";
import { Avatar } from "../../ui/Avatar.js";

const Scene = <M>(h: Html.H<M>, art: LocationArt) =>
  Match.value(art).pipe(
    Match.when("tree", () => [
      h.rect.attrs({ width: "40", height: "40", fill: "#E3ECDC" }),
      h.path.attrs({ d: "M0 32q20-5 40 0v8H0z", fill: "#A9C194" }),
      h.path.attrs({ d: "M20 33V20", stroke: "#6B5A45", "stroke-width": "2.4", "stroke-linecap": "round" }),
      h.path.attrs({ d: "M13.5 25a5.5 5.5 0 0 1-1.6-10.7 8.2 8.2 0 0 1 16.2 0A5.5 5.5 0 0 1 26.5 25z", fill: "#6F9A5D" }),
    ]),
    Match.when("hill", () => [
      h.rect.attrs({ width: "40", height: "40", fill: "#E0E8F1" }),
      h.circle.attrs({ cx: "27", cy: "14", r: "5", fill: "#EDB768" }),
      h.path.attrs({ d: "M0 30C8 28 12 19 19 19s12 9 21 10v11H0z", fill: "#8FA9D3" }),
      h.path.attrs({ d: "M0 35q22-8 40-2v7H0z", fill: "#6F9A8A" }),
    ]),
    Match.when("pond", () => [
      h.rect.attrs({ width: "40", height: "40", fill: "#F1EAD6" }),
      h.path.attrs({ d: "M0 21q10-6 20-3t20-2v24H0z", fill: "#A9C194" }),
      h.ellipse.attrs({ cx: "21", cy: "29", rx: "13", ry: "5.5", fill: "#8FB4D3" }),
      h.path.attrs({
        d: "M15 28h7M20 31h6",
        stroke: "#E0E8F1",
        "stroke-width": "1.4",
        "stroke-linecap": "round",
      }),
    ]),
    Match.exhaustive,
  );

export const LocationTile = <M>(h: Html.H<M>, art: LocationArt) =>
  Avatar(h, {
    child: h.svg
      .attrs({ viewBox: "0 0 40 40", width: "40", height: "40", "aria-hidden": "true" })
      .children(...Scene(h, art)),
  });
