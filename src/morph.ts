import { slideSize } from "./slideSize";

export function objectName(value: unknown) {
  return typeof value === "string"
    ? value.replace(/[\x00-\x1f]/g, "").slice(0, 200)
    : "";
}
const kind = (item) =>
  item.video ? "video" : item.src ? "picture" : item.shape ? "shape" : "text";
const forced = (item) => objectName(item.objectName).startsWith("!!");

// Reserve explicit names first. Do not let a layer move steal the target
// of a later text or image match.
function pair(previous, items) {
  const used = new Set<number>(),
    matches = new Map<number, number>();
  function pass(key: (item: any) => string) {
    const pool = new Map<string, number[]>();
    previous.forEach((item, i) => {
      if (used.has(i)) return;
      const k = key(item);
      if (!k) return;
      if (!pool.has(k)) pool.set(k, []);
      pool.get(k).push(i);
    });
    items.forEach((item, i) => {
      if (matches.has(i)) return;
      const candidates = pool.get(key(item));
      if (!candidates?.length) return;
      const j = candidates.shift();
      used.add(j);
      matches.set(i, j);
    });
  }
  pass((a) => (forced(a) ? kind(a) + ":" + a.objectName : ""));
  pass((a) => (forced(a) ? "" : kind(a) + ":" + (a.src || a.text || a.color)));
  pass((a) => (forced(a) ? "" : kind(a)));
  return matches;
}

export function morph(
  stage: HTMLElement,
  out: HTMLElement,
  previous,
  current,
  option: string,
) {
  const old = Array.from(out.querySelectorAll<HTMLElement>(".prOldItem"));
  const nodes = Array.from(stage.querySelectorAll<HTMLElement>(".item"));
  const matches = pair(previous.items, current.items);
  const size = slideSize(previous);
  const animations: Animation[] = [];
  const overlays: HTMLElement[] = [];
  const timing: KeyframeAnimationOptions = {
    duration: (current.speed ?? 0.8) * 1000,
    easing: "cubic-bezier(.3,0,.2,1)",
  };
  function animate(node: HTMLElement, ...frames: Keyframe[]) {
    const animation = node.animate(frames, timing);
    animations.push(animation);
    return animation;
  }
  const hide = (node: HTMLElement) =>
    animate(node, { visibility: "hidden" }, { visibility: "hidden" });
  // Temporary spans live in aria-hidden copies. React keeps ownership of
  // the original text and restores it automatically at the last frame.
  function pieces(node: HTMLElement, parts: string[]) {
    const copy = node.cloneNode(false) as HTMLElement;
    copy.removeAttribute("data-enter");
    copy.className = "prOldItem";
    copy.setAttribute("aria-hidden", "true");
    copy.style.pointerEvents = "none";
    const spans: HTMLElement[] = [];
    for (const part of parts) {
      if (!part.trim()) {
        copy.append(part);
        continue;
      }
      const span = document.createElement("span");
      span.textContent = part;
      span.style.display = "inline-block";
      copy.append(span);
      spans.push(span);
    }
    node.after(copy);
    overlays.push(copy);
    hide(node);
    return spans;
  }
  let remaining = 600;
  const segmenter =
    option === "byObject"
      ? null
      : new Intl.Segmenter(undefined, {
          granularity: option === "byChar" ? "grapheme" : "word",
        });
  function textMotion(a, b, source: HTMLElement, target: HTMLElement) {
    if (
      !segmenter ||
      kind(b) !== "text" ||
      a.rotate ||
      b.rotate ||
      a.flipH ||
      b.flipH ||
      a.flipV ||
      b.flipV ||
      !a.text ||
      !b.text ||
      a.text.length + b.text.length > 4096
    )
      return false;
    const split = (s: string) =>
      Array.from(segmenter.segment(s), (p) => p.segment);
    const before = split(a.text),
      after = split(b.text);
    if (before.length + after.length > remaining) return false;
    remaining -= before.length + after.length;
    const from = pieces(source, before),
      to = pieces(target, after);
    const positions = from.map((span) => span.getBoundingClientRect());
    const ends = to.map((span) => span.getBoundingClientRect());
    const used = new Set<number>();
    to.forEach((span, i) => {
      const j = from.findIndex(
        (other, k) => !used.has(k) && other.textContent === span.textContent,
      );
      if (j < 0) {
        animate(
          span,
          { opacity: 0 },
          { opacity: 0, offset: 0.62 },
          { opacity: 1 },
        );
        return;
      }
      used.add(j);
      hide(from[j]);
      const x = positions[j],
        y = ends[i];
      span.style.transformOrigin = "0 0";
      // Give crossing words opposite arcs. Fade unmatched fragments
      // separately so replacements don't print over the departing text.
      const dx = x.left - y.left,
        dy = x.top - y.top;
      const rise =
        option === "byWord" && i === j
          ? 0
          : Math.sign(dx) * Math.min(Math.abs(dx) * 0.6, y.height * 1.5);
      const ratio = x.height / Math.max(1, y.height);
      const frames = Array.from({ length: 13 }, (_, k) => {
        const t = k / 12;
        return {
          transform: `translate(${dx * (1 - t)}px,${dy * (1 - t) + rise * Math.sin(t * Math.PI)}px) scale(${ratio + (1 - ratio) * t})`,
        };
      });
      animate(span, ...frames);
      if (a.color !== b.color)
        animate(span, { color: a.color }, { color: b.color });
    });
    from.forEach((span, i) => {
      if (!used.has(i))
        animate(
          span,
          { opacity: 1 },
          { opacity: 0, offset: 0.32 },
          { opacity: 0 },
        );
    });
    return true;
  }
  nodes.forEach((node, i) => {
    if (node.style.display === "none") return;
    const j = matches.get(i);
    if (j === undefined) {
      animate(node, { opacity: 0 }, { opacity: 1 });
      return;
    }
    const a = previous.items[j],
      b = current.items[i];
    if (textMotion(a, b, old[j], node)) return;
    const changed = a.text !== b.text || a.src !== b.src;
    if (!changed) hide(old[j]);
    const start = {
      left: (a.x / size.width) * 100 + "%",
      top: (a.y / size.height) * 100 + "%",
      width: (a.w / size.width) * 100 + "%",
      height: (a.h / size.height) * 100 + "%",
      rotate: (a.rotate || 0) + "deg",
      fontSize: ((a.size || 32) / size.width) * 100 + "cqw",
      color: a.color,
      backgroundColor: a.shape ? a.color : "transparent",
    };
    const end = {
      left: node.style.left,
      top: node.style.top,
      width: node.style.width,
      height: node.style.height,
      rotate: (b.rotate || 0) + "deg",
      fontSize: node.style.fontSize,
      color: b.color,
      backgroundColor: b.shape ? b.color : "transparent",
    };
    animate(
      node,
      { ...start, opacity: changed ? 0 : 1 },
      ...(changed ? [{ opacity: 0, offset: 0.55 }] : []),
      { ...end, opacity: 1 },
    );
    if (changed)
      animate(
        old[j],
        { ...start, opacity: 1 },
        { opacity: 0, offset: 0.45 },
        { ...end, opacity: 0 },
      );
  });
  // Only crossfade the backdrop. A matched object must be visible
  // from its first frame, even when both slides have an opaque fill.
  const fade = animate(out, { opacity: 1 }, { opacity: 1 });
  animate(
    stage,
    { backgroundColor: "transparent" },
    { backgroundColor: stage.style.backgroundColor },
  );
  const backdrop = stage.querySelector<HTMLElement>(".back");
  if (backdrop) animate(backdrop, { opacity: 0 }, { opacity: 1 });
  const clean = () => overlays.forEach((n) => n.remove());
  fade.onfinish = clean;
  return () => {
    animations.forEach((a) => a.cancel());
    clean();
  };
}
