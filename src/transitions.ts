// Only fixed, known PresentationML elements may be written to a slide.
const effects = new Map([
  ["None", "cut"],
  ["Fade", "fade"],
  ["Move", "fade"],
  ["Push", 'push dir="l"'],
  ["Wipe", 'wipe dir="r"'],
  ["Split", 'split orient="vert" dir="out"'],
  ["Zoom", 'zoom dir="in"'],
  ["Circle", "circle"],
  ["Diamond", "diamond"],
  ["Blinds", 'blinds dir="vert"'],
  ["Box", 'box dir="out"'],
  ["Plus", "plus"],
  ["Wheel", 'wheel spokes="1"'],
  ["Cover", 'cover dir="lu"'],
  ["Uncover", 'pull dir="l"'],
  ["Random Bars", 'randomBar dir="vert"'],
  ["Checkerboard", 'checker dir="horz"'],
  ["Comb", 'comb dir="horz"'],
  ["Dissolve", "dissolve"],
  ["Strips", 'strips dir="lu"'],
  ["Wedge", "wedge"],
  ["Newsflash", "newsflash"],
  ["Random", "random"],
]);
export const transitions = Array.from(effects.keys());
const p14 = "http://schemas.microsoft.com/office/powerpoint/2010/main";
const mc = "http://schemas.openxmlformats.org/markup-compatibility/2006";
export function readTransition(node?: Element) {
  const tag = node?.firstElementChild?.localName;
  const transition =
    transitions.find((name) => effects.get(name).split(" ")[0] === tag) ??
    "None";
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
    speed,
    advanceSeconds: advance >= 100 && advance <= 3600000 ? advance / 1000 : 0,
    advanceClick: !["0", "false"].includes(node.getAttribute("advClick")),
  };
}
export function transitionXml({
  transition,
  speed,
  advanceSeconds,
  advanceClick,
}) {
  const effect = effects.get(transition) ?? "fade";
  const ms = Number.isFinite(speed)
    ? Math.max(100, Math.min(10000, Math.round(speed * 1000)))
    : 800;
  const spd = ms < 600 ? "fast" : ms > 1100 ? "slow" : "med";
  const advance = Math.round(advanceSeconds * 1000);
  const timing =
    advance >= 100 && advance <= 3600000 ? ' advTm="' + advance + '"' : "";
  const click = advanceClick === false ? ' advClick="0"' : "";
  return `<p:transition spd="${spd}"${timing}${click} xmlns:mc="${mc}" xmlns:p14="${p14}" mc:Ignorable="p14" p14:dur="${ms}"><p:${effect}/></p:transition>`;
}

// Each rectangle returns to the origin along the same line. This gives one
// interpolable clipping path without copying media or rasterizing slide text.
export function revealTiles(node: HTMLElement, name: string, seconds: number) {
  const grid = new Map([
    ["Random Bars", [40, 1]],
    ["Comb", [1, 12]],
    ["Checkerboard", [12, 8]],
    ["Dissolve", [20, 12]],
    ["Strips", [1, 16]],
  ]).get(name);
  if (!grid) return;
  const [cols, rows] = grid;
  const delays = Array.from({ length: cols * rows }, (_, i) => {
    const row = Math.floor(i / cols);
    if (name === "Comb") return 0;
    if (name === "Strips") return (rows - 1 - row) / rows;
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
      const reverse = name === "Strips" || (name === "Comb" && y % 2);
      const a = (100 * (reverse ? x + 1 - width : x)) / cols,
        b = (100 * (reverse ? x + 1 : x + width)) / cols;
      const top = (100 * y) / rows,
        bottom = (100 * (y + 1)) / rows;
      const start = a + "% " + top + "%";
      points.push(
        start,
        b + "% " + top + "%",
        b + "% " + bottom + "%",
        a + "% " + bottom + "%",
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
