import type { GuestAvatarOptions } from "../ui/Avatar.js";

/* Fake Guests, from tools/design-system/data.js. Each has a placeholder
 * portrait until real photos exist. */
export const guests = {
  william: { name: "William", portrait: { coat: "black", ears: "flop" } },
  pepper: { name: "Pepper", portrait: { coat: "spotted", ears: "perk" } },
  birdie: { name: "Birdie", portrait: { coat: "golden", ears: "flop" } },
  mochi: { name: "Mochi", portrait: { coat: "cream", ears: "fold" } },
  tofu: { name: "Tofu", portrait: { coat: "cream", ears: "perk" } },
  biscuit: { name: "Biscuit", portrait: { coat: "red", ears: "flop" } },
  olive: { name: "Olive", portrait: { coat: "grey", ears: "perk" } },
  rufus: { name: "Rufus", portrait: { coat: "chocolate", ears: "flop" } },
  maple: { name: "Maple", portrait: { coat: "chocolate", ears: "fold" } },
  ziggy: { name: "Ziggy", portrait: { coat: "brindle", ears: "perk" } },
  hazel: { name: "Hazel", portrait: { coat: "golden", ears: "fold" } },
  bruno: { name: "Bruno", portrait: { coat: "black", ears: "perk" } },
  clementine: { name: "Clementine", portrait: { coat: "red", ears: "fold" } },
  winston: { name: "Winston", portrait: { coat: "brindle", ears: "flop" } },
  juniper: { name: "Juniper", portrait: { coat: "grey", ears: "flop" } },
  otis: { name: "Otis", portrait: { coat: "golden", ears: "perk" } },
  pickles: { name: "Pickles", portrait: { coat: "spotted", ears: "flop" } },
} satisfies Record<string, GuestAvatarOptions>;

export type GuestId = keyof typeof guests;
export const guestIds = Object.keys(guests) as readonly GuestId[];

/** `count` Guests, cycling through the fixture. */
export const someGuests = (count: number) =>
  Array.from({ length: count }, (_, i) => guests[guestIds[i % guestIds.length] ?? "william"]);

/* Worst case (break-ui): long names, a missing photo. */
export const worstCase = {
  longGuest: { name: "Sir Reginald Barksworth III" },
  hyphenated: { name: "Zoë-Mae" },
  longLabel: "Cancel every visit this week, including the recurring ones",
  longTitle: "The Larz Anderson Park Off-Leash Meadow (Upper Field, near the Temple)",
  longDescription:
    "Enclosed lawn with a double gate, two water fountains, a shaded seating area and a separate small-dog run that is closed for reseeding until further notice.",
};
