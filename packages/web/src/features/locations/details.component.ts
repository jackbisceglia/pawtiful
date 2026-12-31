import type { Location } from "@pawtiful/core/modules/locations/contract/schema";
import type { DateTime } from "effect";
import type { Html } from "effect/ui/html";

import { timezoneAbbreviation } from "../../lib/locations/timezone.js";
import { Routes } from "../../routes/index.js";
import { Icon, type IconName } from "../../ui/Icon.js";
import { Sheet } from "../../ui/Sheet.js";
import { Sunset } from "./sunset.component.js";

const directions = ({ latitude, longitude }: Location) =>
  `https://www.google.com/maps/dir/?api=1&destination=${String(latitude)},${String(longitude)}`;

type DetailOptions = {
  readonly icon: IconName;
  readonly title: string;
  readonly meta?: string | undefined;
  readonly action: string;
};

const Detail = <M>(h: Html.H<M>, { icon, title, meta, action }: DetailOptions) => [
  Icon(h, icon),
  h.span.class("location-detail__words").children(
    h.span.class("location-detail__title").children(title),
    meta !== undefined && h.span.class("location-detail__meta").children(meta),
  ),
  h.span.class("location-detail__action").children(action),
];

type LocationDetailsOptions<M> = {
  readonly id: string;
  readonly location: Location;
  readonly now: DateTime.Utc;
  readonly open: boolean;
  readonly onClose: M;
};

/** Where a Location is, with directions to it and its flyer. */
export const LocationDetails = <M>(h: Html.H<M>, { id, location, now, open, onClose }: LocationDetailsOptions<M>) => {
  const { title, address, city, region, zip, timezone } = location;
  const town = `${city}, ${region} ${zip}`;

  return Sheet(
    h,
    { id, open, title, banner: Sunset(h), onClose },
    h.ul.class("location-details").children(
      h.li.children(
        // A new tab, so the schedule stays open behind the map.
        h.a.class("location-detail").attrs({ href: directions(location), target: "_blank", rel: "noopener" }).children(
          ...Detail(h, {
            icon: "mapPin",
            ...(address === null ? { title: town } : { title: address, meta: town }),
            action: "Directions",
          }),
        ),
      ),
      h.li.children(
        h.a.class("location-detail").attr("href", Routes.Flyer.href({ params: { id: location.id } })).children(
          ...Detail(h, { icon: "printer", title: "Flyer", meta: "With a QR code for this schedule", action: "Print" }),
        ),
      ),
    ),
    h.p.class("location-details__footer").children(Icon(h, "clock"), timezoneAbbreviation(timezone, now)),
  );
};
