import { Array, Boolean, Option, Record } from "effect";

import type { RowGuest } from "../ui/Avatar.js";

export const Guests = {
  william: { id: "william", name: "William", portrait: { coat: "black", ears: "flop" } },
  pepper: { id: "pepper", name: "Pepper", portrait: { coat: "spotted", ears: "perk" } },
  birdie: { id: "birdie", name: "Birdie", portrait: { coat: "golden", ears: "flop" } },
  mochi: { id: "mochi", name: "Mochi", portrait: { coat: "cream", ears: "fold" } },
  tofu: { id: "tofu", name: "Tofu", portrait: { coat: "cream", ears: "perk" } },
  biscuit: { id: "biscuit", name: "Biscuit", portrait: { coat: "red", ears: "flop" } },
  olive: { id: "olive", name: "Olive", portrait: { coat: "grey", ears: "perk" } },
  rufus: { id: "rufus", name: "Rufus", portrait: { coat: "chocolate", ears: "flop" } },
  maple: { id: "maple", name: "Maple", portrait: { coat: "chocolate", ears: "fold" } },
  ziggy: { id: "ziggy", name: "Ziggy", portrait: { coat: "brindle", ears: "perk" } },
  hazel: { id: "hazel", name: "Hazel", portrait: { coat: "golden", ears: "fold" } },
  bruno: { id: "bruno", name: "Bruno", portrait: { coat: "black", ears: "perk" } },
  clementine: { id: "clementine", name: "Clementine", portrait: { coat: "red", ears: "fold" } },
  winston: { id: "winston", name: "Winston", portrait: { coat: "brindle", ears: "flop" } },
  juniper: { id: "juniper", name: "Juniper", portrait: { coat: "grey", ears: "flop" } },
  otis: { id: "otis", name: "Otis", portrait: { coat: "golden", ears: "perk" } },
  pickles: { id: "pickles", name: "Pickles", portrait: { coat: "spotted", ears: "flop" } },
} satisfies Record<string, RowGuest>;

export type GuestId = keyof typeof Guests;
export const guestIds = Record.keys(Guests);

/** Builds `count` sample Guests. Ids stay unique when `count` exceeds the fixture. */
export const someGuests = (count: number): readonly RowGuest[] =>
  Boolean.match(count > 0, {
    // makeBy always yields at least one element, so zero Guests has to skip it.
    onTrue: () =>
      Array.makeBy(count, (i) => {
        const guest = Guests[Option.getOrElse(Array.get(guestIds, i % guestIds.length), (): GuestId => "william")];
        return { ...guest, id: `${guest.id}-${String(i)}` };
      }),
    onFalse: () => [],
  });

export const WorstCase = {
  longGuest: { id: "longGuest", name: "Sir Reginald Barksworth III" },
  hyphenated: { id: "hyphenated", name: "Zoë-Mae" },
  longLabel: "Cancel every visit this week, including the recurring ones",
  longTitle: "The Larz Anderson Park Off-Leash Meadow (Upper Field, near the Temple)",
  longDescription:
    "Enclosed lawn with a double gate, two water fountains, a shaded seating area and a separate small-dog run that is closed for reseeding until further notice.",
};
