import React, { useState } from "react";
import { textBox } from "./model";
import { Workflow } from "lucide-react";
const palettes = {
  Marine: ["#164678", "#1869a9", "#117f8d", "#166a5e"],
  Berry: ["#553691", "#7949a7", "#97357d", "#aa3960"],
  Earth: ["#6d432a", "#a64b1c", "#857225", "#496d3b"],
};
function layout(kind, labels, colors, click) {
  const objects = [],
    n = labels.length;
  function rect(x, y, w, h, color = "#b7c8da", cue = 0) {
    objects.push({
      ...textBox("", x, y, 0, color),
      w,
      h,
      shape: true,
      cue,
      enter: "Fade",
      duration: 0.35,
    });
  }
  function box(i, x, y, w, h) {
    const cue = click ? i + 1 : 0;
    rect(x, y, w, h, colors[i % 4], cue);
    const size = Math.max(
      11,
      Math.min(25, (w - 24) / (labels[i].length * 0.67)),
    );
    objects.push({
      ...textBox(labels[i], x + 12, y + h / 2 - size * 0.65, size, "#ffffff"),
      w: w - 20,
      h: h - 8,
      cue,
      enter: "Rise",
      duration: 0.4,
    });
  }
  const step = 884 / n;
  if (kind === "Hierarchy") {
    const gap = 884 / (n - 1);
    rect(478, 128, 4, 118);
    rect(38 + gap / 2, 241, 884 - gap, 4);
    box(0, 341, 64, 278, 88);
    for (let i = 1; i < n; i++) {
      const x = 38 + (i - 1) * gap;
      rect(x + gap / 2 - 2, 242, 4, 85);
      box(i, x + 6, 325, gap - 12, 88);
    }
  } else if (kind === "Cycle") {
    for (let i = 0; i < n; i++) {
      const a = (i * Math.PI * 2) / n - Math.PI / 2,
        b = a + Math.PI / n;
      objects.push({
        ...textBox(
          ["→", "↘", "↓", "↙", "←", "↖", "↑", "↗"][
            (Math.round((b * 4) / Math.PI) + 10) % 8
          ],
          460 + 278 * Math.cos(b),
          246 + 174 * Math.sin(b),
          34,
          "#41719c",
        ),
        w: 50,
      });
      box(i, 384 + 278 * Math.cos(a), 235 + 174 * Math.sin(a), 192, 70);
    }
  } else {
    if (kind === "Timeline") rect(36, 268, 888, 4);
    for (let i = 0; i < n; i++) {
      const x = 38 + i * step;
      if (kind === "Process" && i < n - 1)
        objects.push({
          ...textBox("→", x + step - 18, 245, 30, "#4376af"),
          w: 40,
        });
      if (kind === "Timeline") {
        rect(x + step / 2 - 2, i % 2 ? 270 : 201, 4, 70);
        rect(x + step / 2 - 7, 263, 14, 14, colors[i % 4]);
      }
      box(
        i,
        x + 17,
        kind === "Timeline"
          ? i % 2
            ? 337
            : 115
          : kind === "Stairs"
            ? 355 - (i * 265) / (n - 1)
            : 222,
        step - 34,
        90,
      );
    }
  }
  return objects;
}
export function Diagram({ insert }) {
  const [open, toggle] = useState(false),
    [text, set] = useState("Plan\nDesign\nProduce\nDeliver"),
    [kind, choose] = useState("Process"),
    [palette, tint] = useState("Marine"),
    [click, step] = useState(true);
  const labels = text
    .split("\n")
    .map((t) => t.trim())
    .filter(Boolean);
  const valid =
    labels.length >= 3 &&
    labels.length <= 6 &&
    labels.every((s) => s.length <= 16);
  const items = valid ? layout(kind, labels, palettes[palette], click) : [];
  return (
    <>
      <button onClick={() => toggle(true)}>
        <Workflow />
        Diagram
      </button>
      {open && (
        <div className="shade">
          <div className="dialog queryBox">
            <h2>Diagram slide</h2>
            <div className="line10">
              {["Process", "Timeline", "Hierarchy", "Cycle", "Stairs"].map(
                (k) => (
                  <button
                    key={k}
                    className={k === kind ? "chosen" : ""}
                    onClick={() => choose(k)}
                  >
                    {k}
                  </button>
                ),
              )}
            </div>
            <div className="line10">
              <textarea
                aria-label="Diagram labels"
                rows={7}
                value={text}
                onChange={(e) => set(e.target.value)}
              />
              <svg
                viewBox="0 0 960 540"
                style={{ background: "#ffffff", width: 420, borderRadius: 10 }}
              >
                {items.map((a, i) =>
                  a.shape ? (
                    <rect
                      key={i}
                      x={a.x}
                      y={a.y}
                      width={a.w}
                      height={a.h}
                      fill={a.color}
                    />
                  ) : (
                    <text
                      key={i}
                      x={a.x}
                      y={a.y + a.size}
                      fill={a.color}
                      fontSize={a.size}
                      fontWeight="bold"
                    >
                      {a.text}
                    </text>
                  ),
                )}
              </svg>
            </div>
            <small>
              Enter 3–6 labels, one per line, up to 16 characters each. The new
              slide uses editable objects.
            </small>
            <div className="line10">
              <select
                aria-label="Diagram colours"
                value={palette}
                onChange={(e) => tint(e.target.value)}
              >
                {Object.keys(palettes).map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
              <label>
                <input
                  type="checkbox"
                  checked={click}
                  onChange={(e) => step(e.target.checked)}
                />{" "}
                Reveal on click
              </label>
              <div className="grow" />
              <button onClick={() => toggle(false)}>Cancel</button>
              <button
                className="primary"
                disabled={!valid}
                onClick={() => {
                  insert({ bg: "#ffffff", items, transition: "Fade" });
                  toggle(false);
                }}
              >
                Insert diagram
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
export function Timing({ item, edit, n }) {
  return (
    <>
      <label>
        Click group
        <select
          aria-label="Click group"
          value={item.cue || 0}
          onChange={(e) => edit(n, { cue: +e.target.value })}
        >
          {Array.from({ length: 21 }, (_, i) => (
            <option key={i} value={i}>
              {i ? "Click " + i : "Automatic"}
            </option>
          ))}
        </select>
      </label>
      <label>
        After entrance
        <select
          value={item.after || "Stay"}
          onChange={(e) => edit(n, { after: e.target.value })}
        >
          {["Stay", "Pulse", "Tilt", "Fade out", "Fly out", "Shrink"].map(
            (t) => (
              <option key={t}>{t}</option>
            ),
          )}
        </select>
      </label>
      {item.after && item.after !== "Stay" && (
        <label>
          Hold (s)
          <input
            type="number"
            min="0"
            step=".1"
            value={item.hold ?? 1}
            onChange={(e) => edit(n, { hold: Math.max(0, +e.target.value) })}
          />
        </label>
      )}
      <small>
        Same groups play together. Click groups and after-effects are saved in
        Omega projects.
      </small>
    </>
  );
}
export function animateItem(element, it) {
  const frames = {
    Pulse: [{ scale: "1" }, { scale: "1.18" }, { scale: "1" }],
    Tilt: [
      { rotate: "0deg" },
      { rotate: "-7deg" },
      { rotate: "7deg" },
      { rotate: "0deg" },
    ],
    "Fade out": [{ opacity: 1 }, { opacity: 0 }],
    "Fly out": [
      { translate: "0", opacity: 1 },
      { translate: "105cqw", opacity: 0 },
    ],
    Shrink: [
      { scale: "1", opacity: 1 },
      { scale: ".05", opacity: 0 },
    ],
  }[it.after];
  if (!frames) return;
  const delay = (+it.delay || 0) + (it.duration ?? 0.65) + (it.hold ?? 1);
  return element.animate(frames, {
    duration: 650,
    delay: delay * 1000,
    easing: "ease-in-out",
    fill: "forwards",
  });
}
