import { schedule, starts, followCue, separate } from "./animationSchedule";
import { masks, exitMasks } from "./entrances";
// PresentationML timing. Times are milliseconds, path coordinates are fractions
// of slide width and height. The editor represents one entrance and one follow-up.
const pml = "http://schemas.openxmlformats.org/presentationml/2006/main";
const elements = (el: Element | Document, key: string) =>
  Array.from(el.getElementsByTagNameNS(pml, key));
const child = (el: Element, key: string) =>
  Array.from(el?.children || []).find((n) => n.localName === key);
const bounded = (n: number, limit: number, d = 0) =>
  Number.isFinite(n) ? Math.min(limit, Math.max(0, n)) : d;
const ms = (n: number, d: number) => Math.round(bounded(n, 3600, d) * 1000);
const start = (delay: number | string) =>
  '<p:stCondLst><p:cond delay="' + delay + '"/></p:stCondLst>';
const coord = (n: number) => Number(n.toFixed(8));
function path(x: number, y: number, arc: boolean) {
  const end = coord(x) + " " + coord(y);
  if (!arc) return "M 0 0 L " + end + " E";
  // Convert the quadratic used by the presentation canvas to a cubic.
  return (
    "M 0 0 C " +
    [x / 3, y / 3 - 120 / 540, (2 * x) / 3, (2 * y) / 3 - 120 / 540]
      .map(coord)
      .join(" ") +
    " " +
    end +
    " E"
  );
}
// Editors that ignore the extension still receive the full native timeline.
// Shape IDs include background and master decorations, so never use a bare
// array index to restore links.
const linkNamespace = "urn:omegaoffice:slides:animation-starts:1";
function startExtension(items: any[], ids: number[], offset: number) {
  const links: string[] = [];
  items.forEach((item, i) => {
    const mode = item.startMode;
    if (!starts.includes(mode) || mode === "Manual") return;
    const previous = i + offset ? ids[i + offset] : 0;
    links.push(
      `<oo:link shape="${ids[i + offset + 1]}" previous="${previous}" mode="${mode}" offset="${ms(item.delay, 0)}"/>`,
    );
  });
  return links.length
    ? `<p:extLst><p:ext uri="${linkNamespace}"><oo:starts xmlns:oo="${linkNamespace}">${links.join("")}</oo:starts></p:ext></p:extLst>`
    : "";
}
function restoreStarts(
  doc: XMLDocument,
  targets: Map<string, any>,
  entrances: Set<any>,
) {
  const timing = child(doc.documentElement, "timing");
  const ext = Array.from(child(timing, "extLst")?.children ?? []).find(
    (e) =>
      e.namespaceURI === pml &&
      e.localName === "ext" &&
      e.getAttribute("uri") === linkNamespace,
  );
  const root = ext?.firstElementChild;
  if (
    root?.namespaceURI !== linkNamespace ||
    root.localName !== "starts" ||
    root.childElementCount > targets.size
  )
    return;
  const links = new Map<string, Element>();
  for (const el of Array.from(root.children)) {
    const key = el.getAttribute("shape");
    if (el.namespaceURI !== linkNamespace || el.localName !== "link" || !key)
      continue;
    if (links.has(key)) return;
    links.set(key, el);
  }
  let priorId = "0",
    previous;
  for (const [id, item] of targets) {
    const el = links.get(id);
    const mode = el?.getAttribute("mode");
    const offset = el?.getAttribute("offset");
    // Compare against native values before mutating the previous shape.
    const native = { ...item };
    if (
      el &&
      entrances.has(item) &&
      starts.includes(mode) &&
      mode !== "Manual" &&
      /^\d{1,7}$/.test(offset) &&
      Number(offset) <= 3600000 &&
      el.getAttribute("previous") === priorId
    ) {
      const delay = Number(offset) / 1000;
      const candidate = { ...native, startMode: mode, delay };
      const computed = schedule(
        previous ? [previous, candidate] : [candidate],
      ).at(-1);
      if (computed.cue === item.cue && computed.delay === item.delay) {
        item.startMode = mode;
        item.delay = delay;
      }
    }
    previous = native;
    priorId = id;
  }
}
export function addSlideTiming(xml: string, items: any[], offset: number) {
  // PowerPoint expects a media shape ID to match the poster relationship.
  // Reserve these before assigning IDs to the other shapes in the new deck.
  const pattern = /<p:cNvPr\s+id="(\d+)"/g;
  const ids = Array.from(xml.matchAll(pattern), (m) => Number(m[1]));
  if (ids.length !== 1 + offset + items.length)
    throw Error("Unexpected PPTX shape count");
  const media = (k: number) => !!items[k - 1 - offset]?.video;
  const used = new Set(ids.filter((_, k) => media(k)));
  let fresh = 2,
    index = 0;
  xml = xml.replace(pattern, (_, value) => {
    const k = index++;
    let id = Number(value);
    if (!media(k) && used.has(id)) {
      while (used.has(fresh)) fresh++;
      id = fresh++;
    }
    used.add(id);
    ids[k] = id;
    return '<p:cNvPr id="' + id + '"';
  });
  let id = 2;
  const groups = new Map<number, string[]>();
  schedule(items).forEach((it, i) => {
    const cue = Math.trunc(bounded(it.cue, 20));
    const target =
      '<p:tgtEl><p:spTgt spid="' + ids[i + offset + 1] + '"/></p:tgtEl>';
    const delay = ms(it.delay, 0),
      duration = Math.max(1, ms(it.duration, 0.65));
    const follow = Math.max(1, ms(it.afterDuration, 0.65));

    function behavior(time: number, attrs: string[] = [], reverse = false) {
      const names = attrs.length
        ? "<p:attrNameLst>" +
          attrs.map((a) => "<p:attrName>" + a + "</p:attrName>").join("") +
          "</p:attrNameLst>"
        : "";
      return (
        '<p:cBhvr><p:cTn id="' +
        ++id +
        '" dur="' +
        time +
        '" fill="hold"' +
        (reverse ? ' autoRev="1"' : "") +
        "/>" +
        target +
        names +
        "</p:cBhvr>"
      );
    }
    const visible = (v: boolean) =>
      "<p:set>" +
      behavior(1, ["style.visibility"]) +
      '<p:to><p:strVal val="' +
      (v ? "visible" : "hidden") +
      '"/></p:to></p:set>';
    const fade = (inside: boolean, time: number, filter = "fade") =>
      '<p:animEffect transition="' +
      (inside ? "in" : "out") +
      '" filter="' +
      filter +
      '">' +
      behavior(time) +
      "</p:animEffect>";
    const motion = (time: number, route: string) =>
      '<p:animMotion origin="layout" path="' +
      route +
      '" pathEditMode="relative">' +
      behavior(time, ["ppt_x", "ppt_y"]) +
      "</p:animMotion>";
    const scale = (time: number, from: number, to: number, reverse = false) =>
      "<p:animScale>" +
      behavior(time, [], reverse) +
      '<p:from x="' +
      from +
      '" y="' +
      from +
      '"/><p:to x="' +
      to +
      '" y="' +
      to +
      '"/></p:animScale>';
    function add(kind: string, preset: number, at: number, body: string) {
      const group = kind === "entr" ? cue : followCue(it);
      const effects = groups.get(group) || [];
      groups.set(group, effects);
      const node = group && !effects.length ? "clickEffect" : "withEffect";
      effects.push(
        '<p:par><p:cTn id="' +
          ++id +
          '" presetID="' +
          preset +
          '" presetClass="' +
          kind +
          '" fill="hold" nodeType="' +
          node +
          '">' +
          start(at) +
          "<p:childTnLst>" +
          body +
          "</p:childTnLst></p:cTn></p:par>",
      );
    }
    if (
      cue ||
      delay ||
      (it.startMode && it.startMode !== "Manual") ||
      (it.enter && it.enter !== "None")
    ) {
      let main = "",
        preset = 1;
      const mask = masks.find((m) => m.name === it.enter);
      if (mask) {
        preset = mask.preset;
        main = fade(true, duration, mask.filter);
      } else
        switch (it.enter) {
          case "Fade":
            preset = 10;
            main = fade(true, duration);
            break;
          case "Rise":
          case "Glide":
          case "Arc":
            preset = 2;
            main = motion(
              duration,
              it.enter === "Rise"
                ? "M 0 0.2 L 0 0 E"
                : it.enter === "Glide"
                  ? "M -0.2 0 L 0 0 E"
                  : "M -0.2 0.2 C -0.15 -0.1 -0.08 -0.1 0 0 E",
            );
            break;
          case "Scale":
            preset = 23;
            main = scale(duration, 1000, 100000);
            break;
          case "Spin":
            preset = 19;
            main =
              '<p:animRot by="21600000">' + behavior(duration) + "</p:animRot>";
            break;
        }
      add("entr", preset, delay, visible(true) + main);
    }
    const at = separate(it)
      ? ms(it.hold, 0)
      : delay + duration + ms(it.hold, 1);
    const exit = exitMasks.find((m) => m.name === it.after);
    if (exit) add("exit", exit.preset, at, fade(false, follow, exit.filter));
    switch (it.after) {
      case "Line path":
      case "Arc path": {
        const x = bounded(it.pathX + 960, 1920, 1110) - 960,
          y = bounded(it.pathY + 960, 1920, 960) - 960;
        add(
          "path",
          0,
          at,
          motion(follow, path(x / 960, y / 540, it.after === "Arc path")),
        );
        break;
      }
      case "Pulse":
        add("emph", 6, at, scale(Math.ceil(follow / 2), 100000, 118000, true));
        break;
      case "Tilt":
        add(
          "emph",
          8,
          at,
          '<p:animRot by="420000">' +
            behavior(Math.ceil(follow / 2), [], true) +
            "</p:animRot>",
        );
        break;
      case "Fade out":
        add("exit", 10, at, fade(false, follow));
        break;
      case "Fly out":
        add(
          "exit",
          2,
          at,
          motion(follow, path(1.05, 0, false)) + fade(false, follow),
        );
        break;
      case "Shrink":
        add("exit", 23, at, scale(follow, 100000, 5000) + fade(false, follow));
        break;
    }
  });
  if (!groups.size) return xml;
  const parallel = (body: string, delay: string | number) =>
    '<p:par><p:cTn id="' +
    ++id +
    '" fill="hold">' +
    start(delay) +
    "<p:childTnLst>" +
    body +
    "</p:childTnLst></p:cTn></p:par>";
  const sequence = [...groups]
    .sort(([a], [b]) => a - b)
    .map(([cue, items]) =>
      parallel(parallel(items.join(""), 0), cue ? "indefinite" : 0),
    )
    .join("");
  const timing =
    '<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>' +
    '<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>' +
    sequence +
    '</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>' +
    '<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq>' +
    "</p:childTnLst></p:cTn></p:par></p:tnLst>" +
    startExtension(items, ids, offset) +
    "</p:timing>";
  return xml.replace("</p:sld>", () => timing + "</p:sld>");
}

function startDelay(node: Element) {
  return child(child(node, "stCondLst"), "cond")?.getAttribute("delay");
}
export function readSlideTiming(doc: XMLDocument, targets: Map<string, any>) {
  const main = elements(doc, "cTn").find(
    (n) => n.getAttribute("nodeType") === "mainSeq",
  );
  if (!main) return;
  const entrances = new Set();
  let cue = 0;
  for (const group of Array.from(child(main, "childTnLst")?.children || [])) {
    const top = child(group, "cTn");
    if (!top) continue;
    const effects = elements(group, "cTn").filter((n) =>
      n.hasAttribute("presetClass"),
    );
    if (
      startDelay(top) === "indefinite" ||
      effects.some((e) => e.getAttribute("nodeType") === "clickEffect")
    )
      cue++;
    if (cue > 20) break;
    for (const effect of effects) {
      const shape = elements(effect, "spTgt")[0];
      const item = targets.get(shape?.getAttribute("spid"));
      if (!item || shape.childElementCount) continue; // paragraph builds are not whole-shape animations
      const kind = effect.getAttribute("presetClass");
      let delay = 0;
      for (let n: Element = effect; n && n !== group; n = n.parentElement)
        if (n.localName === "cTn")
          delay += bounded(Number(startDelay(n)), 3600000);
      const motion = elements(effect, "animMotion")[0]?.getAttribute("path");
      const scale = elements(effect, "animScale")[0];
      const spin = elements(effect, "animRot")[0];
      const filter = elements(effect, "animEffect")[0]?.getAttribute("filter");
      const duration =
        elements(effect, "cBhvr").reduce((d, b) => {
          const node = child(b, "cTn");
          const time = bounded(Number(node?.getAttribute("dur")), 3600000);
          return Math.max(
            d,
            time *
              (["1", "true"].includes(node?.getAttribute("autoRev")) ? 2 : 1),
          );
        }, 0) / 1000;
      if (kind === "entr") {
        const preset = Number(effect.getAttribute("presetID"));
        entrances.add(item);
        item.enter = motion
          ? /\bC\b/i.test(motion)
            ? "Arc"
            : /^M\s+0\s/i.test(motion)
              ? "Rise"
              : "Glide"
          : scale
            ? "Scale"
            : spin
              ? "Spin"
              : (masks.find(
                  (m) => m.filter.toLowerCase() === filter?.toLowerCase(),
                )?.name ??
                (filter === "fade" || preset === 10
                  ? "Fade"
                  : preset === 2
                    ? "Rise"
                    : "None"));
        item.delay = delay / 1000;
        item.duration = duration > 0.001 ? duration : 0.65;
        item.cue = cue;
        continue;
      }
      if (kind === "path" && motion) {
        const tokens = motion
          .trim()
          .replace(/\s*E$/i, "")
          .trim()
          .split(/[ ,]+/);
        if (
          !(
            (tokens.length === 6 && tokens[3] === "L") ||
            (tokens.length === 10 && tokens[3] === "C")
          ) ||
          tokens[0] !== "M" ||
          Number(tokens[1]) !== 0 ||
          Number(tokens[2]) !== 0
        )
          continue;
        const x = Number(tokens.at(-2)) * 960,
          y = Number(tokens.at(-1)) * 540;
        if (
          !Number.isFinite(x) ||
          !Number.isFinite(y) ||
          Math.max(Math.abs(x), Math.abs(y)) > 960.01
        )
          continue;
        item.pathX = Math.round(x);
        item.pathY = Math.round(y);
        item.after = tokens[3] === "L" ? "Line path" : "Arc path";
      } else if (kind === "exit")
        item.after = scale
          ? "Shrink"
          : motion
            ? "Fly out"
            : (exitMasks.find(
                (m) => m.filter.toLowerCase() === filter?.toLowerCase(),
              )?.name ?? "Fade out");
      else if (kind === "emph" && (scale || spin))
        item.after = scale ? "Pulse" : "Tilt";
      else continue;
      if (cue > (item.cue || 0)) {
        item.afterCue = cue;
        item.hold = delay / 1000;
        item.afterDuration = duration || 0.65;
        continue;
      }
      if (item.cue == null) item.cue = cue;
      if (!item.enter && delay < 650) item.duration = delay / 1000;
      item.hold = Math.max(
        0,
        Math.round(
          delay - 1000 * ((item.delay || 0) + (item.duration ?? 0.65)),
        ) / 1000,
      );
      item.afterDuration = duration || 0.65;
    }
  }
  restoreStarts(doc, targets, entrances);
}
