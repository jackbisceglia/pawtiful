import type { Location } from "@pawtiful/core/modules/locations/contract/schema";
import { Array, Number, String as Str } from "effect";
import type { Html } from "effect/ui/html";

import { publicUrl, Routes } from "../../routes/index.js";
import { Lockup } from "../../ui/Mark.js";
import dogs from "./dogs.png";
import { QrCode } from "./qr-code.component.js";

/** The largest headline, in percent of the page's width, that leaves room for the dogs. A park's name can have 120 characters. */
const headlineSize = (headline: string) => {
  const longestWord = Array.reduce(Str.split(headline, " "), 0, (longest, word) => Number.max(longest, word.length));
  const fitsHeight = Math.sqrt(3650 / headline.length);
  const fitsWidth = 142 / longestWord;

  return Math.min(12.5, fitsHeight, Number.max(5, fitsWidth));
};

/** One printed page that invites people at a Location to its schedule. */
export const Flyer = <M>(h: Html.H<M>, { id, title }: Pick<Location, "id" | "title">) => {
  const headline = `Who’s going to ${title}?`;
  // People type this one, so it leaves out the ID, where upper and lower case matter.
  const typedUrl = Str.replace(publicUrl(Routes.Locations.href()), "https://", "");

  return h.article.class("flyer").children(
    h.div.class("flyer__page").children(
      Lockup(h),
      h.h1.class("flyer__headline").style({ "--size": `${String(headlineSize(headline))}cqw` }).children(headline),
      h.img.class("flyer__dogs").attrs({ src: dogs, alt: "", width: "1840", height: "1070" }),
      h.div.class("flyer__invite").children(
        QrCode(h, {
          url: publicUrl(Routes.Location.href({ params: { id } })),
          label: `QR code for the ${title} schedule`,
        }),
        h.div.children(
          h.h2.class("flyer__action").children("Scan to see the schedule."),
          h.p.children(
            "Pawtiful is a shared schedule for your dog park. Pick a time, bring your\u00a0dog, and see some friends.",
          ),
          h.p.children("No account needed to look."),
          h.p.class("flyer__url").children(typedUrl),
        ),
      ),
    ),
  );
};
