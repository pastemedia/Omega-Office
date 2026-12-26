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
