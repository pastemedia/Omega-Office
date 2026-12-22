import {
  advanced,
  advancedXml,
  readAdvanced,
  p14,
} from "./advancedTransitions";
// Only fixed, known PresentationML elements may be written to a slide.
const effects = new Map([
  ["None", "cut"],
  ["Fade", "fade"],
  ["Move", "fade"],
  ["Push", "push"],
  ["Wipe", "wipe"],
  ["Split", "split"],
  ["Zoom", "zoom"],
  ["Circle", "circle"],
  ["Diamond", "diamond"],
  ["Blinds", "blinds"],
  ["Box", "box"],
  ["Plus", "plus"],
  ["Wheel", "wheel"],
  ["Cover", "cover"],
  ["Uncover", "pull"],
  ["Random Bars", "randomBar"],
  ["Checkerboard", "checker"],
  ["Comb", "comb"],
  ["Dissolve", "dissolve"],
  ["Strips", "strips"],
  ["Wedge", "wedge"],
  ["Newsflash", "newsflash"],
  ["Random", "random"],
]);
export const transitions = [
  ...Array.from(effects.keys()).slice(0, -1),
  "Morph",
  ...advanced.keys(),
  "Random",
];
const sides = { l: "Left", r: "Right", u: "Up", d: "Down" };
const corners = {
  lu: "Up left",
  ru: "Up right",
  ld: "Down left",
  rd: "Down right",
};
const orientation = { horz: "Horizontal", vert: "Vertical" };
const inOut = { in: "In", out: "Out" };
const black = { "0": "Direct", "1": "Through black" };
const choices = new Map<string, Record<string, string>>([
  ["Morph", { byObject: "Objects", byWord: "Words", byChar: "Characters" }],
  ["Push", sides],
  ["Wipe", sides],
  ["Cover", { ...sides, ...corners }],
  ["Uncover", { ...sides, ...corners }],
  ["Strips", corners],
  ["Zoom", inOut],
  ["Box", inOut],
  ["Comb", orientation],
  ["Checkerboard", orientation],
  ["Random Bars", orientation],
  ["Blinds", orientation],
  [
    "Split",
    {
      "vert-out": "Vertical out",
      "vert-in": "Vertical in",
      "horz-out": "Horizontal out",
      "horz-in": "Horizontal in",
    },
  ],
  [
    "Wheel",
    {
      "1": "1 spoke",
      "2": "2 spokes",
      "3": "3 spokes",
      "4": "4 spokes",
      "8": "8 spokes",
    },
  ],
  ["Fade", black],
  ["None", black],
]);
for (const [name, effect] of advanced)
  choices.set(
    name,
    Object.fromEntries(
      Object.entries(effect.options).map(([key, v]) => [key, v.label]),
    ),
  );
const defaults = new Map([
  ["Cover", "lu"],
  ["Wipe", "r"],
  ["Box", "out"],
  ["Random Bars", "vert"],
  ["Blinds", "vert"],
]);
export function effectOptions(name: string) {
  return Object.entries(choices.get(name) ?? {});
}
export function optionFor(name: string, value?: string) {
  const options = choices.get(name);
  return options && typeof value === "string" && Object.hasOwn(options, value)
    ? value
    : (defaults.get(name) ?? Object.keys(options ?? {})[0]);
}
function attribute(name: string) {
  if (name === "Wheel") return "spokes";
  if (name === "Fade" || name === "None") return "thruBlk";
  return "dir";
}
function optionXml(name: string, value?: string) {
  const option = optionFor(name, value);
  if (!option) return "";
  if (name === "Split") {
    const [orient, dir] = option.split("-");
    return ` orient="${orient}" dir="${dir}"`;
  }
  if (attribute(name) === "thruBlk" && option === "0") return "";
  return ` ${attribute(name)}="${option}"`;
}
function readOption(name: string, node?: Element) {
  if (!node) return;
  const dir = node.getAttribute("dir");
  if (name === "Split")
    return optionFor(
      name,
      (node.getAttribute("orient") || "horz") + "-" + (dir || "out"),
    );
  if (name === "Wheel")
    return optionFor(name, node.getAttribute("spokes") || "4");
  if (attribute(name) === "thruBlk")
    return ["true", "1"].includes(node.getAttribute("thruBlk")) ? "1" : "0";
  const fallback =
    name === "Box" || name === "Zoom"
      ? "out"
      : name === "Strips"
        ? "lu"
        : choices.get(name) === orientation
          ? "horz"
          : "l";
  return optionFor(name, dir || fallback);
}

export function transitionStyle(name: string, option: string) {
  if (!option) return {};
  if (name === "Wheel")
    return {
      maskImage: `repeating-conic-gradient(black 0deg calc(var(--wheel-turn) / ${option}),transparent 0deg calc(360deg / ${option}))`,
    };
  if (["Push", "Cover", "Wipe", "Uncover"].includes(name)) {
    const x = option.includes("r") ? -100 : option.includes("l") ? 100 : 0;
    const y = option.includes("d") ? -100 : option.includes("u") ? 100 : 0;
    return {
      "--travel": `translate(${x}%,${y}%)`,
      "--edge": `inset(${Math.max(y, 0)}% ${Math.max(-x, 0)}% ${Math.max(-y, 0)}% ${Math.max(x, 0)}%)`,
    };
  }
  return {};
}

const omega = "https://github.com/pastemedia/Omega-Office/ns/slides";

const p159 = "http://schemas.microsoft.com/office/powerpoint/2015/09/main";
const isMorph = (node?: Element) =>
  node?.namespaceURI === p159 && node.localName === "morph";
const mc = "http://schemas.openxmlformats.org/markup-compatibility/2006";
export function selectTransition(nodes: Element[]) {
  // An unknown newer choice must not hide a usable compatibility fallback.
  return (
    nodes.find(
      (n) => isMorph(n.firstElementChild) || readAdvanced(n.firstElementChild),
    ) ??
    nodes.find((n) => n.parentElement?.localName === "Fallback") ??
    nodes[0]
  );
}
export function readTransition(node?: Element) {
  const tag = node?.firstElementChild?.localName;
  const transition =
    tag === "fade" && node.getAttributeNS(omega, "effect") === "Move"
      ? "Move"
      : tag === "zoom" && node.getAttributeNS(omega, "effect") === "Box"
        ? "Box"
        : (transitions.find((name) => effects.get(name) === tag) ?? "None");
  if (!node) return { transition };
  const ms = Number(node.getAttributeNS(p14, "dur"));
  const advance = Number(node.getAttribute("advTm"));
  const speed =
    ms >= 100 && ms <= 10000
      ? ms / 1000
      : node.getAttribute("spd") === "slow"
        ? 1.5
        : node.getAttribute("spd") === "med"
          ? 0.8
          : 0.4;
  return {
    transition,
    transitionOption: readOption(transition, node.firstElementChild),
    ...readAdvanced(node.firstElementChild),
    ...(isMorph(node.firstElementChild)
      ? {
          transition: "Morph",
          transitionOption: optionFor(
            "Morph",
            node.firstElementChild.getAttribute("option"),
          ),
        }
      : {}),
    speed,
    advanceSeconds: advance >= 100 && advance <= 3600000 ? advance / 1000 : 0,
    advanceClick: !["0", "false"].includes(node.getAttribute("advClick")),
  };
}
export function transitionXml(
  { transition, transitionOption, speed, advanceSeconds, advanceClick },
  sound = "",
) {
  // Older Omega decks can still contain p:box. Write only standard effects.
  const box = transition === "Box";
  const effect = box ? "zoom" : (effects.get(transition) ?? "fade");
  const extension =
    box || transition === "Move"
      ? `xmlns:omega="${omega}" mc:Ignorable="p14 omega" omega:effect="${box ? "Box" : "Move"}"`
      : 'mc:Ignorable="p14"';
  const ms = Number.isFinite(speed)
    ? Math.max(100, Math.min(10000, Math.round(speed * 1000)))
    : 800;
  const spd = ms < 600 ? "fast" : ms > 1100 ? "slow" : "med";
  const advance = Math.round(advanceSeconds * 1000);
  const timing =
    advance >= 100 && advance <= 3600000 ? ' advTm="' + advance + '"' : "";
  const click = advanceClick === false ? ' advClick="0"' : "";
  const morph = transition === "Morph";
  const modern = morph
    ? `<p159:morph option="${optionFor("Morph", transitionOption)}"/>`
    : advancedXml(transition, transitionOption);
  if (modern) {
    const start = `<p:transition spd="${spd}"${timing}${click}`;
    const end = sound + "</p:transition>";
    return `<mc:AlternateContent xmlns:mc="${mc}" xmlns:p14="${p14}"><mc:Choice ${morph ? `xmlns:p159="${p159}" Requires="p159"` : 'Requires="p14"'}>${start} p14:dur="${ms}">${modern}${end}</mc:Choice><mc:Fallback>${start}><p:fade/>${end}</mc:Fallback></mc:AlternateContent>`;
  }
  return `<p:transition spd="${spd}"${timing}${click} xmlns:mc="${mc}" xmlns:p14="${p14}" ${extension} p14:dur="${ms}"><p:${effect}${optionXml(transition ?? "Fade", transitionOption)}/>${sound}</p:transition>`;
}

// Each rectangle returns to the origin along the same line. This gives one
// interpolable clipping path without copying media or rasterizing slide text.
export function revealTiles(
  node: HTMLElement,
  name: string,
  seconds: number,
  option?: string,
) {
  const grid = new Map([
    ["Random Bars", [40, 1]],
    ["Comb", [1, 12]],
    ["Checkerboard", [12, 8]],
    ["Dissolve", [20, 12]],
    ["Strips", [1, 16]],
  ]).get(name);
  if (!grid) return;
  const [cols, rows] = grid;
  const transpose =
    name === "Random Bars" ? option === "horz" : option === "vert";
  const point = (x: number, y: number) =>
    transpose ? y + "% " + x + "%" : x + "% " + y + "%";
  const delays = Array.from({ length: cols * rows }, (_, i) => {
    const row = Math.floor(i / cols);
    if (name === "Comb") return 0;
    if (name === "Strips")
      return (option?.endsWith("d") ? row : rows - 1 - row) / rows;
    if (name === "Checkerboard") return (i + row) % 2;
    return Math.random();
  });
  const frames = Array.from({ length: 21 }, (_, step) => {
    const points = ["0% 0%"];
    const spread = name === "Dissolve" ? 9 : name === "Random Bars" ? 3 : 1;
    delays.forEach((delay, i) => {
      const y = Math.floor(i / cols),
        x = i % cols;
      const width = Math.min(
        1,
        Math.max(0, (step / 20) * (1 + spread) - spread * delay),
      );
      const reverse =
        (name === "Strips" && option?.startsWith("l")) ||
        (name === "Comb" && y % 2);
      const a = (100 * (reverse ? x + 1 - width : x)) / cols,
        b = (100 * (reverse ? x + 1 : x + width)) / cols;
      const top = (100 * y) / rows,
        bottom = (100 * (y + 1)) / rows;
      const start = point(a, top);
      points.push(
        start,
        point(b, top),
        point(b, bottom),
        point(a, bottom),
        start,
        "0% 0%",
      );
    });
    return { clipPath: "polygon(" + points.join(",") + ")" };
  });
  return node.animate(frames, {
    duration: seconds * 1000,
    easing: "ease-in-out",
  });
}
