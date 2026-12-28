import type { Location } from "@pawtiful/core/modules/locations/contract/schema";
import { Array, Number, String as Str } from "effect";
import type { Html } from "effect/ui/html";

import { publicUrl, Routes } from "../../routes/index.js";
import { Lockup } from "../../ui/Mark.js";
import { QrCode } from "./qr-code.component.js";
import scene from "./scene.png";

/** The largest headline, in percent of the page's width, that stays in the sky above the dogs. A park's name can have 120 characters. */
const headlineSize = (headline: string) => {
  const longestWord = Array.reduce(Str.split(headline, " "), 0, (longest, word) => Number.max(longest, word.length));
  const fitsHeight = Math.sqrt(2650 / headline.length);
  const fitsWidth = 135 / longestWord;

  return Number.min(11, Number.min(fitsHeight, Number.max(4.6, fitsWidth)));
};

/** One printed page that invites people at a Location to its schedule. */
export const Flyer = <M>(h: Html.H<M>, { id, title }: Pick<Location, "id" | "title">) => {
  const lines = [`Heading to ${title}?`, "Tell the other\u00a0dogs."];
  // People type this one, so it leaves out the ID, where upper and lower case matter.
  const typedUrl = Str.replace(publicUrl(Routes.Locations.href()), "https://", "");

  return h.article.class("flyer").children(
    h.div.class("flyer__page").children(
      h.div.class("flyer__scene").children(
        h.img.class("flyer__art").attrs({ src: scene, alt: "", width: "2000", height: "1776" }),
        h.div.class("flyer__sky").children(
          Lockup(h),
          h.h1
            .class("flyer__headline")
            .style({ "--size": `${String(headlineSize(Array.join(lines, " ")))}cqw` })
            .children(Array.map(lines, (line) => h.span.class("flyer__line").key(line).children(line, " "))),
        ),
      ),
      h.div.class("flyer__invite").children(
        h.div.class("flyer__words").children(
          h.h2.class("flyer__action").children("Post your time. See\u00a0who’s\u00a0going."),
          h.p.children("Free to look, no account\u00a0needed."),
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
