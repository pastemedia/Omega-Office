import React, { useRef } from "react";
export function at(a, t) {
  const points = [
    { time: 0, frame: a.frames[0] },
    ...(a.keys || []),
    { time: 1, frame: a.frames[1], ease: a.endEase },
  ];
  const right = Math.max(
    1,
    points.findIndex((k) => k.time >= Math.min(1, t)),
  );
  const u = points[right - 1],
    v = points[right];
  const f = Math.min(1, Math.max(0, (t - u.time) / (v.time - u.time)));
  const mix =
    v.ease === "Hold"
      ? f >= 1
        ? 1
        : 0
      : v.ease === "Ease in"
        ? f * f * f
        : v.ease === "Ease out"
          ? 1 - (1 - f) ** 3
          : v.ease === "Linear"
            ? f
            : v.ease === "Smooth" || a.smooth
              ? f * f * (3 - 2 * f)
              : f;
  return u.frame.map((x, i) => x + (v.frame[i] - x) * mix);
}
export function grade(a) {
  return (
    "brightness(" +
    (a.brightness ?? 100) +
    "%) contrast(" +
    (a.contrast ?? 100) +
    "%) saturate(" +
    (a.saturation ?? 100) +
    "%)"
  );
}
export function Effects({ a, change, t, seek }) {
  const keys = a.keys || [];
  const easing = (val, set) => (
    <label>
      Incoming curve
      <select
        aria-label="Incoming curve"
        value={val || "Default"}
        onChange={(e) => set(e.target.value)}
      >
        {["Default", "Linear", "Smooth", "Ease in", "Ease out", "Hold"].map(
          (m) => (
            <option key={m}>{m}</option>
          ),
        )}
      </select>
    </label>
  );
  const save = (next) => change({ keys: next, motion: "Custom" });
  const inside =
    t > 0 && t < 1 && !keys.some((k) => Math.abs(k.time - t) < 0.001);
  return (
    <details className="effects">
      <summary>Colour &amp; keyframes</summary>
      {["brightness", "contrast", "saturation"].map((name) => (
        <label key={name}>
          {name} {a[name] ?? 100}%
          <input
            type="range"
            min="0"
            max="200"
            value={a[name] ?? 100}
            onChange={(e) => change({ [name]: +e.target.value })}
          />
        </label>
      ))}
      <button
        onClick={() =>
          change({ brightness: 100, contrast: 100, saturation: 100 })
        }
      >
        Reset colour
      </button>
      <small>Scrub inside the scene to add a camera position.</small>
      <button
        disabled={!inside}
        onClick={() =>
          save(
            [...keys, { time: t, frame: at(a, t) }].sort(
              (u, v) => u.time - v.time,
            ),
          )
        }
      >
        Add keyframe
      </button>
      {keys.map((k, j) => (
        <div key={j}>
          <label>
            Position {Math.round(k.time * 100)}%
            <input
              aria-label="Keyframe position"
              type="range"
              min={(keys[j - 1]?.time ?? 0) + 0.001}
              max={(keys[j + 1]?.time ?? 1) - 0.001}
              value={k.time}
              step=".001"
              onChange={(e) => {
                const time = +e.target.value;
                save(keys.map((key, i) => (i === j ? { ...key, time } : key)));
                seek(time);
              }}
            />
          </label>
          {easing(k.ease, (ease) =>
            save(keys.map((key, i) => (i === j ? { ...key, ease } : key))),
          )}
          <button onClick={() => seek(k.time)}>
            Go to {(k.time * a.duration).toFixed(2)}s
          </button>
          {["Horizontal", "Vertical", "Zoom"].map((label, i) => (
            <label key={i}>
              {label} {Math.round(k.frame[i] * 100)}%
              <input
                type="range"
                min={i === 2 ? 1 : 0}
                max={i === 2 ? 5 : 1}
                step=".01"
                value={k.frame[i]}
                onChange={(e) => {
                  seek(k.time);
                  save(
                    keys.map((v, n) =>
                      j !== n
                        ? v
                        : {
                            ...v,
                            frame: v.frame.map((x, m) =>
                              m === i ? +e.target.value : x,
                            ),
                          },
                    ),
                  );
                }}
              />
            </label>
          ))}
          <button onClick={() => save(keys.filter((v) => v !== k))}>
            Remove keyframe
          </button>
        </div>
      ))}
      <small>Final camera segment</small>
      {easing(a.endEase, (endEase) => change({ endEase }))}
      <button onClick={() => change({ keys: [], endEase: "Default" })}>
        Clear intermediate frames
      </button>
    </details>
  );
}
let buffer;
export function keyed(video, a) {
  if (!a.green) return video;
  if (!buffer) buffer = document.createElement("canvas");
  if (buffer.width !== video.width || buffer.height !== video.height) {
    buffer.width = video.width;
    buffer.height = video.height;
  }
  const x = buffer.getContext("2d", { willReadFrequently: true });
  x.drawImage(video, 0, 0);
  const image = x.getImageData(0, 0, buffer.width, buffer.height),
    p = image.data;
  for (let i = 0; i < p.length; i += 4) {
    const diff = p[i + 1] - Math.max(p[i], p[i + 2]) - (a.threshold ?? 45);
    if (diff > 0) p[i + 3] = Math.max(0, 255 - diff * 12);
  }
  x.putImageData(image, 0, 0);
  return buffer;
}
export function Handle({ left, a, commit }) {
  const start = useRef(null);
  const delta = (e) =>
    ((e.clientX - start.current) * a.duration) /
    e.currentTarget.parentElement.offsetWidth;
  return (
    <span
      className={left ? "edge left" : "edge right"}
      title={left ? "Drag trim in" : "Drag trim out"}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        start.current = e.clientX;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (start.current != null)
          e.currentTarget.style.transform =
            "translateX(" + (e.clientX - start.current) + "px)";
      }}
      onClick={(e) => e.stopPropagation()}
      onPointerCancel={(e) => {
        start.current = null;
        e.currentTarget.style.transform = "";
      }}
      onLostPointerCapture={(e) => {
        start.current = null;
        e.currentTarget.style.transform = "";
      }}
      onPointerUp={(e) => {
        if (start.current == null) return;
        const rate = a.rate ?? 1;
        const max = a.video
          ? left
            ? a.duration + a.trim / rate
            : (a.sourceDuration - a.trim) / rate
          : 120;
        const duration = Math.min(
          max,
          Math.max(
            a.video ? 0.1 : 1,
            Math.round(100 * (a.duration + (left ? -1 : 1) * delta(e))) / 100,
          ),
        );
        e.currentTarget.style.transform = "";
        start.current = null;
        commit(
          left && a.video
            ? {
                duration,
                trim: Math.max(0, a.trim + (a.duration - duration) * rate),
              }
            : { duration },
        );
      }}
    />
  );
}
