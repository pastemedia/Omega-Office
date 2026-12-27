import React from "react";

export interface SlideTheme {
  id: string;
  name: string;
  bg: string;
  ink: string;
  accent: string;
  muted: string;
}

export const SLIDE_THEMES: SlideTheme[] = [
  { id: "minimal", name: "Minimal", bg: "#ffffff", ink: "#111827", accent: "#2563eb", muted: "#64748b" },
  { id: "midnight", name: "Midnight", bg: "#0f172a", ink: "#f8fafc", accent: "#38bdf8", muted: "#94a3b8" },
  { id: "ocean", name: "Ocean", bg: "#eff6ff", ink: "#0c4a6e", accent: "#0284c7", muted: "#0369a1" },
  { id: "sunset", name: "Sunset", bg: "#fff7ed", ink: "#431407", accent: "#ea580c", muted: "#9a3412" },
  { id: "editorial", name: "Editorial", bg: "#faf8f5", ink: "#1c1917", accent: "#b91c1c", muted: "#57534e" },
  { id: "forest", name: "Forest", bg: "#f0fdf4", ink: "#14532d", accent: "#16a34a", muted: "#166534" },
  { id: "slate", name: "Slate", bg: "#f1f5f9", ink: "#0f172a", accent: "#475569", muted: "#64748b" },
];

export function applyThemeToDeck(slides: any[], theme: SlideTheme) {
  return slides.map((s) => ({
    ...s,
    bg: theme.bg,
    items: (s.items || []).map((it: any) =>
      it.src
        ? it
        : it.shape
          ? { ...it, color: theme.accent }
          : { ...it, color: it.size >= 30 ? theme.ink : theme.muted },
    ),
  }));
}

export function computeSnapGuides({
  nx,
  ny,
  w,
  h,
  width,
  height,
  siblings,
  threshold = 7,
}: {
  nx: number;
  ny: number;
  w: number;
  h: number;
  width: number;
  height: number;
  siblings: Array<{ x: number; y: number; w: number; h: number }>;
  threshold?: number;
}) {
  const vTargets = [0, width / 2, width];
  const hTargets = [0, height / 2, height];
  for (const sib of siblings) {
    vTargets.push(sib.x, sib.x + sib.w / 2, sib.x + sib.w);
    hTargets.push(sib.y, sib.y + sib.h / 2, sib.y + sib.h);
  }
  let showV: number | null = null;
  let showH: number | null = null;
  let outX = nx;
  let outY = ny;
  let bestDX = threshold + 1;
  let bestDY = threshold + 1;

  for (const t of vTargets) {
    const candidates: Array<[number, number]> = [
      [Math.abs(nx + w / 2 - t), Math.round(t - w / 2)],
      [Math.abs(nx - t), Math.round(t)],
      [Math.abs(nx + w - t), Math.round(t - w)],
    ];
    for (const [d, snapped] of candidates) {
      if (d <= threshold && d < bestDX) {
        bestDX = d;
        outX = snapped;
        showV = t;
      }
    }
  }
  for (const t of hTargets) {
    const candidates: Array<[number, number]> = [
      [Math.abs(ny + h / 2 - t), Math.round(t - h / 2)],
      [Math.abs(ny - t), Math.round(t)],
      [Math.abs(ny + h - t), Math.round(t - h)],
    ];
    for (const [d, snapped] of candidates) {
      if (d <= threshold && d < bestDY) {
        bestDY = d;
        outY = snapped;
        showH = t;
      }
    }
  }
  return { x: outX, y: outY, showV, showH };
}

export function SlideThemesStrip({
  onApply,
}: {
  onApply: (theme: SlideTheme) => void;
}) {
  return (
    <div className="slThemeStrip" aria-label="Deck themes">
      {SLIDE_THEMES.map((t) => (
        <button
          key={t.id}
          type="button"
          title={`Apply ${t.name} theme to entire deck`}
          onClick={() => onApply(t)}
          style={{ background: t.bg, color: t.ink, borderColor: t.accent }}
        >
          <i style={{ background: t.accent }} />
          {t.name}
        </button>
      ))}
    </div>
  );
}

export function AnimationTimeline({
  items,
  selected,
  onSelect,
}: {
  items: any[];
  selected: number;
  onSelect: (index: number) => void;
}) {
  const animated = items
    .map((it, i) => ({ it, i }))
    .filter(({ it }) => (it.enter && it.enter !== "None") || (it.delay || 0) > 0);
  if (!animated.length) return null;
  const maxEnd = Math.max(
    2,
    ...animated.map(({ it }) => (it.delay || 0) + (it.duration || 0.65)),
  );
  return (
    <div className="slAnimTimeline" aria-label="Animation timeline">
      <div className="slAnimHead">
        <strong>Animation Timeline</strong>
        <span>{maxEnd.toFixed(1)}s</span>
      </div>
      {animated.map(({ it, i }) => {
        const delay = it.delay || 0;
        const dur = it.duration || 0.65;
        return (
          <button
            key={i}
            type="button"
            className={"slAnimRow" + (selected === i ? " active" : "")}
            onClick={() => onSelect(i)}
          >
            <span className="slAnimName">
              {it.src ? "Picture" : it.text?.slice(0, 14) || it.shape || "Object"}
            </span>
            <span className="slAnimTrack">
              <i
                style={{
                  left: (delay / maxEnd) * 100 + "%",
                  width: Math.max(4, (dur / maxEnd) * 100) + "%",
                }}
                title={`${it.enter || "Fade"} · ${delay.toFixed(2)}s → ${(delay + dur).toFixed(2)}s`}
              />
            </span>
          </button>
        );
      })}
    </div>
  );
}

export type AlignScope = "slide" | "selection";
export type AlignAction =
  | "left"
  | "hcenter"
  | "right"
  | "top"
  | "vcenter"
  | "bottom"
  | "distH"
  | "distV"
  | "matchW"
  | "matchH"
  | "snap"
  | "row"
  | "col";

export function applyAlignment<T extends { x: number; y: number; w: number; h: number }>(
  items: T[],
  indices: number[],
  action: AlignAction,
  scope: AlignScope,
  pageW: number,
  pageH: number,
  anchorIdx?: number,
  grid = 16,
  gap = 16,
): T[] {
  const valid = Array.from(new Set(indices)).filter((i) => i >= 0 && i < items.length);
  if (!valid.length) return items;

  const out = items.map((it) => ({ ...it }));
  const sel = valid.map((i) => out[i]);

  const minX = scope === "slide" ? 0 : Math.min(...sel.map((it) => it.x));
  const maxX = scope === "slide" ? pageW : Math.max(...sel.map((it) => it.x + it.w));
  const minY = scope === "slide" ? 0 : Math.min(...sel.map((it) => it.y));
  const maxY = scope === "slide" ? pageH : Math.max(...sel.map((it) => it.y + it.h));
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;

  const anchor =
    anchorIdx !== undefined && anchorIdx >= 0 && anchorIdx < out.length
      ? out[anchorIdx]
      : sel[0];

  if (action === "left") {
    for (const i of valid) out[i].x = Math.round(minX);
  } else if (action === "hcenter") {
    for (const i of valid) out[i].x = Math.round(midX - out[i].w / 2);
  } else if (action === "right") {
    for (const i of valid) out[i].x = Math.round(maxX - out[i].w);
  } else if (action === "top") {
    for (const i of valid) out[i].y = Math.round(minY);
  } else if (action === "vcenter") {
    for (const i of valid) out[i].y = Math.round(midY - out[i].h / 2);
  } else if (action === "bottom") {
    for (const i of valid) out[i].y = Math.round(maxY - out[i].h);
  } else if (action === "matchW") {
    const w = Math.max(12, Math.round(anchor.w));
    for (const i of valid) out[i].w = w;
  } else if (action === "matchH") {
    const h = Math.max(12, Math.round(anchor.h));
    for (const i of valid) out[i].h = h;
  } else if (action === "snap") {
    const g = Math.max(2, grid);
    for (const i of valid) {
      out[i].x = Math.round(out[i].x / g) * g;
      out[i].y = Math.round(out[i].y / g) * g;
      out[i].w = Math.max(g, Math.round(out[i].w / g) * g);
      out[i].h = Math.max(g, Math.round(out[i].h / g) * g);
    }
  } else if (action === "distH" && valid.length >= 3) {
    const sorted = [...valid].sort((a, b) => out[a].x - out[b].x);
    const startX = scope === "slide" ? gap : out[sorted[0]].x;
    const endX =
      scope === "slide"
        ? pageW - gap
        : Math.max(...sorted.map((i) => out[i].x + out[i].w));
    const totalW = sorted.reduce((acc, i) => acc + out[i].w, 0);
    const space = (endX - startX - totalW) / (sorted.length - 1);
    let cursor = startX;
    for (const i of sorted) {
      out[i].x = Math.round(cursor);
      cursor += out[i].w + space;
    }
  } else if (action === "distV" && valid.length >= 3) {
    const sorted = [...valid].sort((a, b) => out[a].y - out[b].y);
    const startY = scope === "slide" ? gap : out[sorted[0]].y;
    const endY =
      scope === "slide"
        ? pageH - gap
        : Math.max(...sorted.map((i) => out[i].y + out[i].h));
    const totalH = sorted.reduce((acc, i) => acc + out[i].h, 0);
    const space = (endY - startY - totalH) / (sorted.length - 1);
    let cursor = startY;
    for (const i of sorted) {
      out[i].y = Math.round(cursor);
      cursor += out[i].h + space;
    }
  } else if (action === "row") {
    const sorted = [...valid].sort((a, b) => out[a].x - out[b].x);
    const totalW = sorted.reduce((acc, i) => acc + out[i].w, 0) + gap * (sorted.length - 1);
    let cursor = scope === "slide" ? Math.max(0, (pageW - totalW) / 2) : out[sorted[0]].x;
    const baseY = scope === "slide" ? pageH / 2 : midY;
    for (const i of sorted) {
      out[i].x = Math.round(cursor);
      out[i].y = Math.round(baseY - out[i].h / 2);
      cursor += out[i].w + gap;
    }
  } else if (action === "col") {
    const sorted = [...valid].sort((a, b) => out[a].y - out[b].y);
    const totalH = sorted.reduce((acc, i) => acc + out[i].h, 0) + gap * (sorted.length - 1);
    let cursor = scope === "slide" ? Math.max(0, (pageH - totalH) / 2) : out[sorted[0]].y;
    const baseX = scope === "slide" ? pageW / 2 : midX;
    for (const i of sorted) {
      out[i].x = Math.round(baseX - out[i].w / 2);
      out[i].y = Math.round(cursor);
      cursor += out[i].h + gap;
    }
  }

  return out;
}

export function AlignDistributePanel({
  items,
  selected,
  pageW,
  pageH,
  onApply,
}: {
  items: any[];
  selected: number;
  pageW: number;
  pageH: number;
  onApply: (nextItems: any[], summary: string) => void;
}) {
  const [scope, setScope] = React.useState<AlignScope>("slide");
  const [picked, setPicked] = React.useState<number[]>([]);
  const [grid, setGrid] = React.useState(16);

  if (!items.length) return null;

  const validPicked = picked.filter((i) => i >= 0 && i < items.length);
  const targets =
    validPicked.length > 0
      ? validPicked
      : selected >= 0 && selected < items.length
        ? [selected]
        : items.map((_, i) => i);

  const toggleIdx = (i: number) => {
    setPicked((prev) =>
      prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i],
    );
  };

  const run = (action: AlignAction, label: string) => {
    const next = applyAlignment(
      items,
      targets,
      action,
      scope,
      pageW,
      pageH,
      selected >= 0 ? selected : undefined,
      grid,
      16,
    );
    onApply(next, `${label} (${targets.length} item${targets.length === 1 ? "" : "s"})`);
  };

  const itemLabel = (it: any, i: number) =>
    it.src ? `Pic ${i + 1}` : it.text?.trim().slice(0, 10) || it.shape || `Obj ${i + 1}`;

  return (
    <details className="slAlignPanel">
      <summary>Align &amp; distribute</summary>
      <div className="slAlignBody">
        <div className="slAlignRow">
          <small>Align to:</small>
          <button
            type="button"
            aria-pressed={scope === "slide"}
            onClick={() => setScope("slide")}
          >
            Slide
          </button>
          <button
            type="button"
            aria-pressed={scope === "selection"}
            onClick={() => setScope("selection")}
          >
            Selection
          </button>
          <div style={{ flex: 1 }} />
          <select
            aria-label="Grid snap size"
            value={grid}
            onChange={(e) => setGrid(Number(e.target.value))}
          >
            {[8, 12, 16, 24].map((g) => (
              <option key={g} value={g}>{g}px</option>
            ))}
          </select>
        </div>

        <div className="slAlignGrid" role="group" aria-label="Alignment actions">
          <button type="button" title="Align left" onClick={() => run("left", "Aligned left")}>Left</button>
          <button type="button" title="Align horizontal center" onClick={() => run("hcenter", "Centered horizontally")}>Center</button>
          <button type="button" title="Align right" onClick={() => run("right", "Aligned right")}>Right</button>
          <button type="button" title="Align top" onClick={() => run("top", "Aligned top")}>Top</button>
          <button type="button" title="Align vertical middle" onClick={() => run("vcenter", "Centered vertically")}>Middle</button>
          <button type="button" title="Align bottom" onClick={() => run("bottom", "Aligned bottom")}>Bottom</button>
        </div>

        <div className="slAlignGrid" role="group" aria-label="Distribution and sizing actions">
          <button
            type="button"
            disabled={targets.length < 3}
            title="Equal horizontal spacing (3+ items)"
            onClick={() => run("distH", "Distributed horizontally")}
          >
            Dist H
          </button>
          <button
            type="button"
            disabled={targets.length < 3}
            title="Equal vertical spacing (3+ items)"
            onClick={() => run("distV", "Distributed vertically")}
          >
            Dist V
          </button>
          <button type="button" title="Snap position and size to grid" onClick={() => run("snap", `Snapped to ${grid}px grid`)}>Snap</button>
          <button type="button" disabled={targets.length < 2} title="Match width to active object" onClick={() => run("matchW", "Matched width")}>Match W</button>
          <button type="button" disabled={targets.length < 2} title="Match height to active object" onClick={() => run("matchH", "Matched height")}>Match H</button>
          <button type="button" disabled={targets.length < 2} title="Arrange evenly in a horizontal row" onClick={() => run("row", "Arranged in row")}>Row</button>
        </div>

        <div className="slAlignRow">
          <button type="button" disabled={targets.length < 2} title="Arrange evenly in a vertical column" onClick={() => run("col", "Arranged in column")}>
            Stack Column
          </button>
          <button
            type="button"
            onClick={() => setPicked(validPicked.length === items.length ? [] : items.map((_, i) => i))}
          >
            {validPicked.length === items.length ? "Clear pick" : "All items"}
          </button>
        </div>

        {items.length > 1 && (
          <div className="slAlignPick" aria-label="Target objects for alignment">
            {items.map((it, i) => (
              <button
                key={i}
                type="button"
                className={validPicked.includes(i) ? "on" : undefined}
                aria-pressed={validPicked.includes(i)}
                onClick={() => toggleIdx(i)}
              >
                {itemLabel(it, i)}
              </button>
            ))}
          </div>
        )}
      </div>
    </details>
  );
}
