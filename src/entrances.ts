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

export const exitMasks = [
  ["Wipe out right", "inset(0 0 0 0)", "inset(0 0 0 100%)"],
  ["Wipe out up", "inset(0 0 0 0)", "inset(0 0 100% 0)"],
  ["Wipe out down", "inset(0 0 0 0)", "inset(100% 0 0 0)"],
  ["Wipe out left", "inset(0 0 0 0)", "inset(0 100% 0 0)"],
  ["Split out", "inset(0 0)", "inset(50% 0)"],
  ["Split out vertical", "inset(0 0)", "inset(0 50%)"],
  ["Circle out", "circle(72%)", "circle(0%)"],
  [
    "Diamond out",
    "polygon(50% -50%,150% 50%,50% 150%,-50% 50%)",
    "polygon(50% 50%,50% 50%,50% 50%,50% 50%)",
  ],
  ["Box out", "inset(0)", "inset(50%)"],
].map(([name, from, to], i) => ({
  ...masks[i],
  name,
  frames: [{ clipPath: from }, { clipPath: to }],
}));
