import type { Location } from "@pawtiful/core/modules/locations/contract/schema";
import { Array, Number, String as Str } from "effect";
import type { Html } from "effect/ui/html";

import { publicUrl, Routes } from "../../routes/index.js";
import { QrCode } from "./qr-code.component.js";
import scene from "./scene.png";

/** The largest headline, in percent of the page's width, that stays in the sky above the dogs. A park's name can have 120 characters. */
const headlineSize = (headline: string) => {
  const longestWord = Array.reduce(Str.split(headline, " "), 0, (longest, word) => Number.max(longest, word.length));
  const fitsHeight = Math.sqrt(3500 / headline.length);
  const fitsWidth = 135 / longestWord;

  return Math.min(11.6, fitsHeight, Number.max(4.6, fitsWidth));
};

/** One printed page that invites people at a Location to its schedule. */
export const Flyer = <M>(h: Html.H<M>, { id, title }: Pick<Location, "id" | "title">) => {
  const headline = `Who’s going\u00a0to ${title}?`;
  // People type this one, so it leaves out the ID, where upper and lower case matter.
  const typedUrl = Str.replace(publicUrl(Routes.Locations.href()), "https://", "");

  return h.article.class("flyer").children(
    h.div.class("flyer__page").children(
      h.div.class("flyer__scene").children(
        h.img.class("flyer__art").attrs({ src: scene, alt: "", width: "2000", height: "1776" }),
        h.h1.class("flyer__headline").style({ "--size": `${String(headlineSize(headline))}cqw` }).children(headline),
      ),
      h.div.class("flyer__invite").children(
        h.div.class("flyer__words").children(
          h.h2.class("flyer__action").children("Scan to see the\u00a0schedule."),
          h.p.children("Pawtiful is a shared schedule for your dog\u00a0park. No account needed to look."),
          h.p.class("flyer__url").children(typedUrl),
        ),
        QrCode(h, {
          url: publicUrl(Routes.Location.href({ params: { id } })),
          label: `QR code for the ${title} schedule`,
        }),
      ),
    ),
  );
};
