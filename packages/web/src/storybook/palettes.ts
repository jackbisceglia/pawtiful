/** The palettes /storybook can compare. Petrol is the app's base and needs no attribute. */
export const palettes = [
  { id: "petrol", label: "Petrol", accent: "Tangerine", colors: ["#0C4A5C", "#E8651E"], note: "Chosen", description: "Deep blue-teal with orange: keeps the forest + clay contrast without the green." },
  { id: "ink", label: "Ink", accent: "Persimmon", colors: ["#1F2A44", "#E5542A"], description: "Near-black navy with a hot orange accent. The most “tool”." },
  { id: "cobalt", label: "Cobalt", accent: "Coral", colors: ["#2B45D4", "#EB4E3D"], description: "Saturated blue with a red-orange accent. Bright and techy." },
  { id: "plum", label: "Plum", accent: "Marigold", colors: ["#4A2366", "#C27A00"], description: "Aubergine with a golden accent: the berry idea, grown up." },
  { id: "rose", label: "Rose", accent: "Teal", colors: ["#A3174F", "#0E8A87"], description: "Raspberry with a cool teal accent." },
  { id: "berry", label: "Berry", accent: "Pink", colors: ["#7A2448", "#B8407C"], note: "Logo colours", description: "From the logo asset: berry, lavender and the pink leash clip." },
  { id: "forest", label: "Forest", accent: "Clay", colors: ["#01542A", "#D4683A"], note: "Original", description: "The original prototype: forest green and cream with clay." },
] as const satisfies readonly {
  id: string;
  label: string;
  accent: string;
  colors: readonly [string, string];
  note?: string;
  description: string;
}[];

export type PaletteId = (typeof palettes)[number]["id"];
export const defaultPalette: PaletteId = "petrol";

export const paletteOf = (id: string | undefined): PaletteId =>
  palettes.find((palette) => palette.id === id)?.id ?? defaultPalette;

export const cyclePalette = (id: PaletteId, step: 1 | -1): PaletteId => {
  const i = palettes.findIndex((palette) => palette.id === id);
  return palettes[(i + step + palettes.length) % palettes.length]?.id ?? defaultPalette;
};
