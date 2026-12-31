import type { Location } from "@pawtiful/core/modules/locations/contract/schema";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { toPreview } from "../../lib/locations/preview.js";
import { Routes } from "../../routes/index.js";
import { Icon } from "../../ui/Icon.js";
import { Row } from "../../ui/Row.js";
import { Sheet } from "../../ui/Sheet.js";

const directions = ({ latitude, longitude }: Location) =>
  `https://www.google.com/maps/dir/?api=1&destination=${String(latitude)},${String(longitude)}`;

type LocationDetailsOptions<M> = {
  readonly id: string;
  readonly location: Location;
  readonly flyer: View.Content<M>;
  readonly open: boolean;
  readonly onClose: M;
};

/** Where a Location is, how to get there, and its flyer. */
export const LocationDetails = <M>(
  h: Html.H<M>,
  { id, location, flyer, open, onClose }: LocationDetailsOptions<M>,
) => {
  const { name: title, address: description } = toPreview(location);

  return Sheet(
    h,
    { id, open, title, description, onClose },
    h.div.class("list location-details").children(
      // A new tab, so the schedule stays open behind the map.
      Row(h, {
        href: directions(location),
        tile: h.span.class("location-details__pin").children(Icon(h, "mapPin")),
        title: "Get directions",
        meta: "Opens Google Maps",
      }).attrs({ target: "_blank", rel: "noopener" }),
      Row(h, {
        href: Routes.Flyer.href({ params: { id: location.id } }),
        tile: flyer,
        title: "Print a flyer",
        meta: "Its QR code opens this schedule",
      }),
    ),
  );
};
