import { Array, Boolean, Option, Order, Record, String as Str } from "effect";

import type { Coat, Ears, RowGuest } from "../ui/Avatar.js";
import type { User, WhoEntry } from "../ui/Schedule.js";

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

/** A Guest at the prototype's park, with how the who's-going list should rank them. */
export type ParkGuest = WhoEntry & { readonly friend: boolean; readonly me: boolean };

const Friends = ["Maya", "Jonah", "Elena"];
const visitor = (
  name: string,
  coat: Coat,
  ears: Ears,
  user: readonly [string, string] | null,
): ParkGuest => {
  const owner = Option.fromNullOr(user);
  const friend = Option.exists(owner, ([first]) => Array.contains(Friends, first));
  const who = Option.match(owner, {
    onNone: (): User => ({ kind: "hidden" }),
    onSome: ([first, last]): User => ({
      kind: Boolean.match(friend, { onTrue: () => "friend" as const, onFalse: () => "other" as const }),
      name: `${first} ${last}`,
    }),
  });
  return { guest: { id: Str.toLowerCase(name), name, portrait: { coat, ears } }, user: who, friend, me: false };
};

export const me: ParkGuest = {
  guest: { id: "guest", name: "William", portrait: { coat: "black", ears: "flop" } },
  user: { kind: "you" },
  friend: false,
  me: true,
};

const Visitors: readonly ParkGuest[] = [
  visitor("Birdie", "golden", "flop", ["Maya", "R."]),
  visitor("Mochi", "cream", "fold", ["Jonah", "K."]),
  visitor("Biscuit", "red", "flop", null),
  visitor("Olive", "grey", "perk", ["Sam", "P."]),
  visitor("Rufus", "chocolate", "flop", ["Elena", "V."]),
  visitor("Ziggy", "brindle", "perk", null),
  visitor("Hazel", "golden", "fold", ["Nora", "B."]),
  visitor("Bruno", "black", "perk", ["Dev", "S."]),
  visitor("Clementine", "red", "fold", ["Ama", "O."]),
  visitor("Winston", "brindle", "flop", null),
  visitor("Juniper", "grey", "flop", ["Kai", "T."]),
  visitor("Otis", "golden", "perk", ["Lena", "M."]),
  visitor("Pickles", "spotted", "flop", ["Marco", "D."]),
  visitor("Tofu", "cream", "perk", ["Jonah", "K."]),
  visitor("Maple", "chocolate", "fold", ["Elena", "V."]),
];

export const park = {
  name: "Griggs Park",
  address: "3 Griggs Rd, Brookline",
  // Placeholder copy until the real Griggs Park details are in.
  description: "Neighborhood park with an off-leash area for dogs.",
  highlights: [
    { icon: "fence", title: "Fenced, double gate", description: "Griggs Rd entrance" },
    { icon: "clock", title: "Off-leash hours", description: "See posted signs" },
    { icon: "droplet", title: "Water fountain", description: "Off November to April" },
    { icon: "tree", title: "Shade on the west side" },
  ],
  day: { label: "Today", date: "Friday, December 18" },
} as const;

/** The prototype's clock, 6:14 PM, in minutes after midnight. */
export const NOW = 18 * 60 + 14;
/** Every slot of the day, 6 AM to 9:30 PM. */
export const slots: readonly number[] = Array.makeBy(32, (i) => 6 * 60 + i * 30);
const Counts: Record<string, number> = {
  360: 1, 390: 0, 420: 3, 450: 5, 480: 6, 510: 4, 540: 2, 570: 1, 600: 0, 630: 1, 660: 2, 690: 1,
  720: 1, 750: 0, 780: 2, 810: 1, 840: 0, 870: 1, 900: 2, 930: 3, 960: 4, 990: 3,
  1020: 6, 1050: 5, 1080: 4, 1110: 2, 1140: 3, 1170: 1, 1200: 0, 1230: 1, 1260: 0, 1290: 0,
};

/** Who's at a slot: you, then Friends, then everyone else. */
export const goingAt = (start: number, joined: readonly number[]): readonly ParkGuest[] => {
  const count = Option.getOrElse(Record.get(Counts, String(start)), () => 0);
  const others = Boolean.match(count > 0, {
    // makeBy always yields at least one element, so an empty slot has to skip it.
    onTrue: () => Array.makeBy(count, (i) => Visitors[(start / 30 + i * 4) % Visitors.length] ?? me),
    onFalse: () => [],
  });
  const all = Boolean.match(Array.contains(joined, start), { onTrue: () => [me, ...others], onFalse: () => others });

  return Array.sort(
    all,
    Order.combine(
      Order.mapInput(Order.flip(Order.Boolean), (guest: ParkGuest) => guest.me),
      Order.mapInput(Order.flip(Order.Boolean), (guest: ParkGuest) => guest.friend),
    ),
  );
};
