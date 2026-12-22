// Office 2010 PresentationML types. Keep labels and attributes in the same
// registry so project data can never supply XML element or attribute names.
export const p14 = "http://schemas.microsoft.com/office/powerpoint/2010/main";
const sides = { l: "Left", r: "Right", u: "Up", d: "Down" };
const horizontal = { l: "Left", r: "Right" };
const orientation = { horz: "Horizontal", vert: "Vertical" };
const zoom = { in: "In", out: "Out" };
const onOff = (label: string) => ({ "0": "", "1": label });
type Attributes = Record<string, string>;
type Options = Record<string, { label: string; attrs: Attributes }>;
const effects = new Map<string, { tag: string; options: Options }>();
function add(
  name: string,
  tag: string,
  dirs: Attributes = {},
  extra?: [string, Attributes],
) {
  const options: Options = {};
  for (const [dir, text] of Object.entries(dirs)) {
    const attrs = tag === "wheelReverse" ? { spokes: dir } : { dir };
    if (extra) {
      const [key, values] = extra;
      for (const [value, label] of Object.entries(values))
        options[dir + "-" + value] = {
          label: [text, label].filter(Boolean).join(" · "),
          attrs: { ...attrs, [key]: value },
        };
    } else options[dir] = { label: text, attrs };
  }
  effects.set(name, { tag, options });
}
add("Flash", "flash");
add("Reveal", "reveal", horizontal, ["thruBlk", onOff("Through black")]);
add("Flip", "flip", horizontal);
add("Switch", "switch", horizontal);
add("Gallery", "gallery", horizontal);
add("Cube", "prism", sides);
add("Doors", "doors", orientation);
add("Window", "window", orientation);
add("Ripple", "ripple", {
  center: "Center",
  lu: "Top left",
  ru: "Top right",
  ld: "Bottom left",
  rd: "Bottom right",
});
add("Honeycomb", "honeycomb");
add("Glitter", "glitter", sides, [
  "pattern",
  { diamond: "Diamond", hexagon: "Hexagon" },
]);
add("Vortex", "vortex", sides);
add("Shred", "shred", zoom, [
  "pattern",
  { strip: "Strips", rectangle: "Rectangles" },
]);
add("Pan", "pan", sides);
add("Ferris Wheel", "ferris", horizontal);
add("Conveyor", "conveyor", horizontal);
add("Fly Through", "flythrough", zoom, ["hasBounce", onOff("Bounce")]);
add("Warp", "warp", zoom);
add("Reverse Wheel", "wheelReverse", {
  "1": "1 spoke",
  "2": "2 spokes",
  "3": "3 spokes",
  "4": "4 spokes",
  "8": "8 spokes",
});

export const advanced = effects;
export function readAdvanced(node?: Element) {
  if (node?.namespaceURI !== p14) return;
  for (const [transition, { tag, options }] of effects) {
    if (node.localName !== tag) continue;
    const keys = Object.keys(options);
    const transitionOption =
      keys.find((key) =>
        Object.entries(options[key].attrs).every(([k, v]) => {
          const raw = node.getAttribute(k);
          const actual = raw === "true" ? "1" : raw === "false" ? "0" : raw;
          return (
            v === (actual ?? (k === "spokes" ? "4" : options[keys[0]].attrs[k]))
          );
        }),
      ) ?? keys[0];
    return { transition, transitionOption };
  }
}
export function advancedXml(name: string, option?: string) {
  const effect = effects.get(name);
  if (!effect) return;
  const attrs =
    effect.options[
      Object.hasOwn(effect.options, option)
        ? option
        : Object.keys(effect.options)[0]
    ]?.attrs ?? {};
  return (
    "<p14:" +
    effect.tag +
    Object.entries(attrs)
      .map(([k, v]) => " " + k + '="' + v + '"')
      .join("") +
    "/>"
  );
}
