import type { Location } from "@pawtiful/core/modules/locations/contract/schema";
import { Array, Option } from "effect";
import type { Html } from "effect/ui/html";

import { toPreview } from "../../lib/locations/preview.js";
import { Routes } from "../../routes/index.js";
import { Button } from "../../ui/Button.js";
import { Highlights } from "../../ui/Card.js";
import { Sheet } from "../../ui/Sheet.js";

const directions = ({ latitude, longitude }: Location) =>
  `https://www.google.com/maps/dir/?api=1&destination=${String(latitude)},${String(longitude)}`;

const timeZoneName = ({ timezone }: Location) =>
  Array.findFirst(
    new Intl.DateTimeFormat("en-US", { timeZone: timezone.id, timeZoneName: "longGeneric" }).formatToParts(),
    ({ type }) => type === "timeZoneName",
  ).pipe(Option.match({ onNone: () => timezone.id, onSome: ({ value }) => value }));

type AboutOptions<M> = {
  readonly location: Location;
  readonly open: boolean;
  readonly onClose: M;
};

export const AboutLocation = <M>(h: Html.H<M>, { location, open, onClose }: AboutOptions<M>) => {
  const { id, title } = location;

  return Sheet(
    h,
    { key: "about", open, label: `About ${title}`, onClose },
    h.h2.class("sheet__title").children(title),
    h.p.class("sheet__body").children(toPreview(location).address),
    Highlights(h, [
      { icon: "mapPin", title: "Get directions", description: "Opens Google Maps", href: directions(location) },
      {
        icon: "printer",
        title: "Print a flyer",
        description: "With a code that opens this page",
        href: Routes.Flyer.href({ params: { id } }),
      },
      { icon: "clock", title: "Park time", description: `Every time here is in ${timeZoneName(location)}` },
    ]),
    Button(h, { variant: "primary", size: "lg", block: true, label: "Done", onPress: onClose }),
  );
};
