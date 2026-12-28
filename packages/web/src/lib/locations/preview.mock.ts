import { LocationId } from "@pawtiful/core/modules/locations/contract/schema";

import type { EventPreview, LocationPreview } from "./preview.js";

const Events: readonly EventPreview[] = [
  {
    time: "4:30 PM",
    otherGuests: [
      { id: "mochi", name: "Mochi", portrait: { coat: "cream", ears: "fold" } },
      { id: "olive", name: "Olive", portrait: { coat: "grey", ears: "perk" } },
      { id: "biscuit", name: "Biscuit", portrait: { coat: "red", ears: "flop" } },
    ],
  },
  {
    time: "5:00 PM",
    yourGuest: { id: "william", name: "William", portrait: { coat: "black", ears: "flop" } },
    otherGuests: [
      { id: "birdie", name: "Birdie", portrait: { coat: "golden", ears: "flop" } },
      { id: "mochi", name: "Mochi", portrait: { coat: "cream", ears: "fold" } },
      { id: "pepper", name: "Pepper", portrait: { coat: "spotted", ears: "perk" } },
      { id: "rufus", name: "Rufus", portrait: { coat: "chocolate", ears: "flop" } },
    ],
  },
  {
    time: "5:30 PM",
    otherGuests: [
      { id: "ziggy", name: "Ziggy", portrait: { coat: "brindle", ears: "perk" } },
      { id: "hazel", name: "Hazel", portrait: { coat: "golden", ears: "fold" } },
    ],
  },
  {
    time: "6:00 PM",
    otherGuests: [
      { id: "biscuit", name: "Biscuit", portrait: { coat: "red", ears: "flop" } },
      { id: "bruno", name: "Bruno", portrait: { coat: "black", ears: "perk" } },
      { id: "clementine", name: "Clementine", portrait: { coat: "red", ears: "fold" } },
      { id: "winston", name: "Winston", portrait: { coat: "brindle", ears: "flop" } },
    ],
  },
];

export const MockLocations: readonly LocationPreview[] = [
  {
    id: LocationId.make("griggs-park1"),
    name: "Griggs Park",
    art: "tree",
    address: "3 Griggs Rd, Brookline, MA",
    day: "Today",
    events: Events,
  },
  {
    id: LocationId.make("corey-hill01"),
    name: "Corey Hill",
    art: "hill",
    address: "Summit Ave, Brookline, MA",
    day: "Tomorrow",
    events: [
      {
        time: "9:00 AM",
        yourGuest: { id: "william", name: "William", portrait: { coat: "black", ears: "flop" } },
        otherGuests: [
          { id: "olive", name: "Olive", portrait: { coat: "grey", ears: "perk" } },
          { id: "biscuit", name: "Biscuit", portrait: { coat: "red", ears: "flop" } },
        ],
      },
      {
        time: "9:30 AM",
        otherGuests: [
          { id: "hazel", name: "Hazel", portrait: { coat: "golden", ears: "fold" } },
          { id: "mochi", name: "Mochi", portrait: { coat: "cream", ears: "fold" } },
        ],
      },
    ],
  },
  {
    id: LocationId.make("larz-anders1"),
    name: "Larz Anderson Park",
    art: "pond",
    address: "Goddard Ave, Brookline, MA",
    day: "Today",
    events: [
      {
        time: "4:00 PM",
        otherGuests: [
          { id: "pepper", name: "Pepper", portrait: { coat: "spotted", ears: "perk" } },
          { id: "ziggy", name: "Ziggy", portrait: { coat: "brindle", ears: "perk" } },
        ],
      },
    ],
  },
];
