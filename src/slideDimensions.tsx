import React, { useState } from "react";
import { wide, slideSize, resizeSlide, validSlideSize } from "./slideSize";
const presets = [
  ["Widescreen", 960, 540],
  ["Standard (4:3)", 720, 540],
  ["Portrait", 540, 960],
  ["Square", 720, 720],
  ["A4 portrait", (210 * 72) / 25.4, (297 * 72) / 25.4],
];
export function SlideDimensions({ data, update }) {
  const initial = slideSize(data[0]);
  const [size, set] = useState(initial);
  const [fit, change] = useState(true);
  return (
    <details>
      <summary>Slide size</summary>
      <label>
        Preset
        <select
          aria-label="Slide size preset"
          value={presets.findIndex(
            ([, w, h]) => w === size.width && h === size.height,
          )}
          onChange={(e) => {
            const [, width, height] = presets[+e.target.value];
            set({ width, height });
          }}
        >
          <option value="-1" disabled>
            Custom
          </option>
          {presets.map(([name], i) => (
            <option value={i} key={name}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {Object.keys(wide).map((k) => (
        <label key={k}>
          Slide {k} (in)
          <input
            aria-label={"Slide " + k + " in inches"}
            type="number"
            min={1}
            max={56}
            step="any"
            value={Number((size[k] / 72).toFixed(5)) || ""}
            onChange={(e) => set({ ...size, [k]: +e.target.value * 72 })}
          />
        </label>
      ))}
      <button onClick={() => set({ width: size.height, height: size.width })}>
        Swap width and height
      </button>
      <label>
        <input
          type="checkbox"
          checked={fit}
          onChange={(e) => change(e.target.checked)}
        />
        Fit and center content
      </label>
      {!validSlideSize(size) && <small>Choose 1–56 inches per side.</small>}
      <button
        disabled={
          !validSlideSize(size) ||
          (initial.width === size.width && initial.height === size.height)
        }
        onClick={() => update(data.map((s) => resizeSlide(s, size, fit)))}
      >
        Resize all slides
      </button>
    </details>
  );
}
