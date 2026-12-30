import type { Html } from "effect/ui/html";

import { Button } from "../ui/Button.js";
import { type Highlight, Highlights } from "../ui/Card.js";

// The parts of the park page design no page uses yet. Move each piece out when one does.

export type LocationHeaderOptions<M> = {
  readonly name: string;
  readonly address: string;
  readonly onInfo?: M | undefined;
};

export const LocationHeader = <M>(h: Html.H<M>, options: LocationHeaderOptions<M>) =>
  h.header.class("location-head").children(
    h.h1.class("location-head__title").children(options.name),
    h.p.class("location-head__addr").children(options.address),
    h.span.class("location-head__info").children(
      Button(h, { variant: "ghost", icon: "info", ariaLabel: `About ${options.name}`, onPress: options.onInfo }),
    ),
  );

export type AboutOptions<M> = {
  readonly name: string;
  readonly description: string;
  readonly highlights: readonly Highlight[];
  readonly onDone?: M | undefined;
}

export const AboutContent = <M>(h: Html.H<M>, options: AboutOptions<M>) => [
  h.h2.class("sheet__title").children(options.name),
  h.p.class("sheet__body").children(options.description),
  Highlights(h, options.highlights),
  Button(h, { variant: "primary", size: "lg", block: true, label: "Done", onPress: options.onDone }),
];
