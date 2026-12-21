// Native whole-object entrance filters. Reveal is the original rightward wipe.
export const masks = [
  { name: "Reveal", preset: 22, filter: "wipe(right)" },
  { name: "Wipe up", preset: 22, filter: "wipe(up)" },
  { name: "Wipe down", preset: 22, filter: "wipe(down)" },
  { name: "Wipe left", preset: 22, filter: "wipe(left)" },
  { name: "Split", preset: 16, filter: "barn(outHorizontal)" },
  { name: "Split vertical", preset: 16, filter: "barn(outVertical)" },
  { name: "Shape", preset: 6, filter: "circle(out)" },
  { name: "Diamond", preset: 8, filter: "diamond(out)" },
  { name: "Box", preset: 4, filter: "box(out)" },
];
export const entrances = [
  "None",
  "Fade",
  "Rise",
  "Glide",
  "Scale",
  "Reveal",
  "Arc",
  "Spin",
  ...masks.slice(1).map((m) => m.name),
];
