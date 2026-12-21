import React from "react";

export function Frames({ opts, patch, width, height }) {
  const boxes = opts.boxes ?? [];
  const update = (i, key, value) =>
    patch({
      boxes: boxes.map((b, j) => (j === i ? { ...b, [key]: value } : b)),
    });
  const move = (i, d) => {
    const next = boxes.slice();
    next.splice(i + d, 0, ...next.splice(i, 1));
    patch({ boxes: next });
  };
  return (
    <details>
      <summary>Linked text frames ({boxes.length})</summary>
      <small>
        One story flows in list order over the manuscript. Use blank pages to
        avoid covering text. Drag frames or enter distances from trim in mm.
      </small>
      <textarea
        aria-label="Frame story"
        rows={5}
        maxLength={50000}
        value={opts.story ?? ""}
        onChange={(e) => patch({ story: e.target.value })}
      />
      <label>
        Type size (pt)
        <input
          type="number"
          min={6}
          max={72}
          value={opts.storySize ?? 11}
          onChange={(e) =>
            patch({ storySize: Math.min(72, Math.max(6, +e.target.value)) })
          }
        />
      </label>
      {boxes.map((b, i) => (
        <fieldset key={i}>
          <legend>Frame {i + 1}</legend>
          {Object.entries({
            page: "Page",
            x: "Left",
            y: "Top",
            w: "Width",
            h: "Height",
          }).map(([k, label]) => (
            <label key={k}>
              {label}
              <input
                aria-label={label + " of frame " + (i + 1)}
                type="number"
                step={k === "page" ? 1 : 0.1}
                min={k === "page" ? 1 : 0}
                max={k === "page" ? 200 : 450}
                value={b[k]}
                onChange={(e) =>
                  update(
                    i,
                    k,
                    k === "page"
                      ? Math.min(200, Math.max(1, Math.trunc(+e.target.value)))
                      : Math.min(450, Math.max(0, +e.target.value)),
                  )
                }
              />
            </label>
          ))}
          <div className="row">
            <button disabled={!i} onClick={() => move(i, -1)}>
              Earlier
            </button>
            <button
              disabled={i === boxes.length - 1}
              onClick={() => move(i, 1)}
            >
              Later
            </button>
            <button
              onClick={() => patch({ boxes: boxes.filter((_, j) => j !== i) })}
            >
              Remove
            </button>
          </div>
        </fieldset>
      ))}
      <button
        disabled={boxes.length >= 64}
        onClick={() =>
          patch({
            boxes: [
              ...boxes,
              {
                page: Math.min(200, (boxes.at(-1)?.page ?? 0) + 1),
                x: 15,
                y: 25,
                w: Math.floor(width - 30),
                h: Math.min(60, height - 40),
              },
            ],
          })
        }
      >
        Add frame
      </button>
    </details>
  );
}

export function overlaps(host: HTMLElement) {
  const intersects = (a: DOMRect, b: DOMRect) =>
    a.left < b.right &&
    a.right > b.left &&
    a.top < b.bottom &&
    a.bottom > b.top &&
    b.width > 0 &&
    b.height > 0;
  for (const frame of host.querySelectorAll(".storyFrame")) {
    const bounds = frame.getBoundingClientRect();
    for (const other of frame.parentElement.querySelectorAll(
      ".storyFrame,.typeset,.running,.folio,.footnotes",
    )) {
      if (other === frame) continue;
      if (other.classList.contains("storyFrame")) {
        if (intersects(bounds, other.getBoundingClientRect())) return true;
        continue;
      }
      const range = document.createRange();
      range.selectNodeContents(other);
      const walker = document.createTreeWalker(other, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        range.selectNodeContents(walker.currentNode);
        if (
          Array.from(range.getClientRects()).some((r) => intersects(bounds, r))
        )
          return true;
      }
      for (const img of other.querySelectorAll("img,table"))
        if (intersects(bounds, img.getBoundingClientRect())) return true;
    }
  }
  return false;
}
export function flowFrames(host: HTMLElement, opts, width, height, patch) {
  const boxes = opts.boxes ?? [],
    story = opts.story ?? "";
  if (!boxes.length && !story) return "";
  let at = 0;
  const ends = [0];
  for (const g of new Intl.Segmenter(undefined, {
    granularity: "grapheme",
  }).segment(story))
    ends.push(g.index + g.segment.length);
  for (const [i, b] of boxes.entries()) {
    const page = host.children[b.page - 1] as HTMLElement;
    if (
      !page ||
      b.w < 1 ||
      b.h < 1 ||
      b.x + b.w > width + 0.001 ||
      b.y + b.h > height + 0.001
    )
      return "Check size and trim bounds of frame " + (i + 1);
    const el = document.createElement("div");
    el.className = "storyFrame";
    Object.assign(el.style, {
      position: "absolute",
      whiteSpace: "pre-wrap",
      overflowWrap: "anywhere",
      overflow: "hidden",
      width: b.w + "mm",
      height: b.h + "mm",
      lineHeight: "1.3",
      fontSize: (opts.storySize ?? 11) + "pt",
      fontFamily: "Georgia, serif",
      touchAction: "none",
    });
    function place(x, y) {
      el.style.left = x + opts.bleed + "mm";
      el.style.top = y + opts.bleed + "mm";
    }
    place(b.x, b.y);
    page.append(el);
    el.onpointerdown = (e) => {
      if (e.button !== 0) return;
      el.setPointerCapture(e.pointerId);
      const scale =
        (width + 2 * opts.bleed) / page.getBoundingClientRect().width;
      const clamp = (v, max) =>
        Math.floor(Math.max(0, Math.min(max, v)) * 10) / 10;
      let x = b.x,
        y = b.y;
      el.onpointermove = (m) => {
        x = clamp(b.x + (m.clientX - e.clientX) * scale, width - b.w);
        y = clamp(b.y + (m.clientY - e.clientY) * scale, height - b.h);
        place(x, y);
      };
      el.onlostpointercapture = () => {
        el.onpointermove = null;
        if (x !== b.x || y !== b.y)
          patch({ boxes: boxes.map((v, j) => (i === j ? { ...v, x, y } : v)) });
      };
    };
    // Find the longest fitting prefix without splitting grapheme clusters.
    let lo = at,
      hi = ends.length - 1;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      el.textContent = story.slice(ends[at], ends[mid]);
      if (
        el.scrollHeight <= el.clientHeight &&
        el.scrollWidth <= el.clientWidth
      )
        lo = mid;
      else hi = mid - 1;
    }
    if (lo < ends.length - 1 && !/\s/.test(story[ends[lo]])) {
      let word = lo;
      while (word > at && !/\s/.test(story[ends[word] - 1])) word--;
      if (word > at) lo = word;
    }
    el.textContent = story.slice(ends[at], ends[lo]);
    at = lo;
  }
  return ends[at] < story.length
    ? "Story overflow — enlarge or add a frame"
    : "";
}
