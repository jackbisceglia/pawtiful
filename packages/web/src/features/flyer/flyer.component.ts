import type { Location } from "@pawtiful/core/modules/locations/contract/schema";
import { Array, Number, String as Str } from "effect";
import type { Html } from "effect/ui/html";

import { Routes } from "../../routes/index.js";
import { Lockup } from "../../ui/Mark.js";
import { QrCode } from "./qr-code.component.js";
import scene from "./scene.png";

/** Finds the largest headline size, in percent of the page's width, that stays in the sky above the dogs. */
const headlineSize = (headline: string) => {
  const longestWord = Array.reduce(Str.split(headline, " "), 0, (longest, word) => Number.max(longest, word.length));
  const fitsHeight = Math.sqrt(2650 / headline.length);
  const fitsWidth = 135 / longestWord;

  return Number.min(11, Number.min(fitsHeight, Number.max(4.6, fitsWidth)));
};

type FlyerProps = {
  readonly location: Pick<Location, "id" | "title">;
  readonly webUrl: string;
};

/** One printed page that invites people at a Location to its schedule. */
export const Flyer = <M>(h: Html.H<M>, { location: { id, title }, webUrl }: FlyerProps) => {
  const headline = `Hope to see you at ${title}.`;
  // People type this address, so it leaves out the ID, where upper and lower case matter.
  const { host, pathname } = new URL(Routes.Locations.href(), webUrl);

  return h.article.class("flyer").children(
    h.div.class("flyer__page").children(
      h.div.class("flyer__scene").children(
        h.img.class("flyer__art").attrs({ src: scene, alt: "", width: "2000", height: "1776" }),
        h.div.class("flyer__sky").children(
          Lockup(h),
          h.h1.class("flyer__headline").style({ "--size": `${String(headlineSize(headline))}cqw` }).children(headline),
        ),
      ),
      h.div.class("flyer__invite").children(
        h.div.class("flyer__words").children(
          h.p.class("flyer__note").children("See when your dog’s friends are stopping\u00a0by."),
          h.p.class("flyer__url").children(host, pathname),
        ),
        QrCode(h, {
          url: new URL(Routes.Location.href({ params: { id } }), webUrl).href,
          label: `QR code for the ${title} schedule`,
        }),
      ),
    ),
  );
};
