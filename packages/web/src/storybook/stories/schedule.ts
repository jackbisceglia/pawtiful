import { Array, Boolean } from "effect";

import { DayBar } from "../../features/visits/day-bar.component.js";
import { NowLine, NowPill } from "../../features/visits/now.component.js";
import { WhoList } from "../../features/visits/who-list.component.js";
import { GuestRow, type MinuteOfDay, PawTrail, Slot, timeLabel } from "../../ui/Slot.js";
import { Hero, Note, pinOf, Section, Specimen, StateMatrix } from "../docs.js";
import { goingAt, NOW, Location } from "../fixtures.js";
import { type H, Message, type Model } from "../model.js";
import { pinned } from "../pinned.js";
import { AboutContent, LocationHeader } from "../schedule.js";

const guestsAt = (start: MinuteOfDay, joined: readonly MinuteOfDay[] = []) =>
  Array.map(goingAt(start, joined), (entry) => entry.guest);
const crowd = Array.map(
  Array.flatMap([1020, 1050, 1080], (start) => guestsAt(start)),
  (guest, i) => ({ ...guest, id: `${guest.id}-${String(i)}` }),
);

export const ScheduleStory = (h: H, model: Model) => [
  Hero(h, {
    eyebrow: "Component",
    title: "Schedule",
    lead: "The park page’s pieces: header, day bar, 30-minute slot rows, the paw trail for open slots, the now line and pill, who’s going, and the About sheet. The Park page story puts them together.",
  }),
  Section(
    h,
    {
      title: "Header and day bar",
      description: "Park name, address and an info button, then the day with previous / next. The header sits on the page colour and casts a soft layered shadow onto the list scrolling under it.",
    },
    Specimen(
      h,
      { tint: true },
      h.div.class("slot-demo").style({ padding: "0" }).children(
        LocationHeader(h, { name: Location.name, address: Location.address }),
        DayBar(h, Location.day),
        h.div.style({ height: "40px" }),
      ),
    ),
  ),
  Section(
    h,
    {
      title: "Slot",
      description: "A title line (time · count · Join), then the dogs at full width. Your dog leads, then friends’, then everyone else’s. Empty slots show a paw trail and no count; past slots have no Join and their tiles lie flat and grey. Click Join.",
    },
    Specimen(
      h,
      { tint: true },
      h.div.class("slot-demo").children(
        Slot(h, { start: 1020, guests: guestsAt(1020), past: true }),
        Slot(h, { start: 1050, guests: [], past: true }),
        NowLine(h, NOW),
        Slot(h, {
          start: 1080,
          guests: guestsAt(1080, Boolean.match(model.going, { onTrue: () => [1080], onFalse: () => [] })),
          going: model.going,
          onJoin: Message.ToggledJoin(),
        }),
        Slot(h, { start: 1110, guests: guestsAt(1110, [1110]), going: true }),
        Slot(h, { start: 1200, guests: [] }),
        Slot(h, { start: 1260, guests: crowd }),
      ),
    ),
  ),
  Section(
    h,
    { title: "Dogs × states", description: "The dogs are one button that opens who’s going. A 4px hit pad around the tiles takes the hover and press overlays; while its popover is open it keeps the hover overlay." },
    Specimen(
      h,
      { tint: true },
      StateMatrix(h, ["default", "hover", "focus", "active", "selected"], [
        {
          label: "Upcoming",
          cell: (state) =>
            pinned(
              GuestRow(h, { guests: guestsAt(1080), time: timeLabel(1080), expanded: state === "selected" }),
              pinOf(state),
            ),
        },
        {
          label: "Past",
          cell: (state) =>
            pinned(
              GuestRow(h, { guests: Array.take(guestsAt(1020), 4), time: timeLabel(1020), past: true, expanded: state === "selected" }),
              pinOf(state),
            ),
        },
      ]),
    ),
  ),
  Section(
    h,
    {
      title: "Paw trail",
      description: "An open slot: five faint prints fading in left to right, drifting a little per slot so no two rows look stamped. Hovering the slot presses them in one after another (2.2s each, 420ms apart), once. Off with reduced motion.",
    },
    Specimen(
      h,
      { tint: true },
      StateMatrix(h, ["default", "hover"], [
        { label: "Open", cell: (state) => pinned(PawTrail(h, { seed: 0 }), pinOf(state)) },
        { label: "Other seeds", cell: () => h.div.class("row").children(PawTrail(h, { seed: 1 }), PawTrail(h, { seed: 2 })) },
        { label: "Past", sub: "No one came", cell: () => PawTrail(h, { seed: 0, past: true }) },
      ]),
    ),
  ),
  Section(
    h,
    {
      title: "Now",
      description: "A coral hairline across the list at the current time, with a dot and a hair of glow. The Now pill floats at the bottom only while that line is off screen; its arrow points the way back. The list opens an hour before now, and the pill scrolls back to half an hour before.",
    },
    Specimen(
      h,
      { tint: true },
      h.div.class("slot-demo").style({ padding: "24px 18px" }).children(NowLine(h, NOW)),
    ),
    Specimen(
      h,
      { tint: true },
      StateMatrix(h, ["default", "hover", "focus", "active"], [
        { label: "Now is below", cell: (state) => h.div.class("sb-in-place").children(pinned(NowPill(h, { direction: "down", shown: true }), pinOf(state))) },
        { label: "Now is above", cell: (state) => h.div.class("sb-in-place").children(pinned(NowPill(h, { direction: "up", shown: true }), pinOf(state))) },
      ]),
    ),
  ),
  Section(
    h,
    {
      title: "Who’s going",
      description: "Tapping the dogs opens this, anchored to them. Each dog and its owner: yours, a friend’s (in brand), someone’s, or “Owner hidden” when it isn’t on their profile.",
    },
    Specimen(h, { tint: true }, h.div.class("who-pop").children(WhoList(h, goingAt(1080, [1080])))),
  ),
  Section(
    h,
    { title: "About sheet", description: "Rises from the bottom over a scrim. Placeholder copy until we have the real Griggs Park details." },
    Specimen(
      h,
      { tint: true },
      h.div.style({ width: "390px", maxWidth: "100%" }).children(
        h.div.class("sb-in-place").children(h.div.class("sheet").children(...AboutContent(h, Location))),
      ),
    ),
  ),
  Section(
    h,
    { title: "Usage" },
    h.ul.class("notes").children(
      Note(h, "check", "Only Join joins. Tapping the dogs only shows who’s going."),
      Note(h, "check", "Counts, never names, in a row: the popover has the names."),
      Note(h, "check", "Coral is only for now. Everything you can press is cobalt or neutral."),
      Note(h, "info", "The day arrows don’t change the day yet: there is one day of fake data."),
    ),
  ),
];
