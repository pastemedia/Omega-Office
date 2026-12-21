import React, { useState, useMemo } from "react";
import { createPortal } from "react-dom";
import {
  shapes,
  diagrams,
  Drawing,
  defaultDrawing,
  parseDrawing,
  renderDrawing,
} from "./drawingModel";
export function drawingImage(d: Drawing) {
  const img = document.createElement("img");
  setDrawing(img, d);
  img.style.width = shapes.includes(d.kind) ? "38%" : "100%";
  return img.outerHTML;
}
function setDrawing(img: HTMLImageElement, d: Drawing) {
  img.src = renderDrawing(d);
  const old = parseDrawing(img.dataset.drawing);
  if (!old || img.alt === [old.kind, ...old.labels].filter(Boolean).join(" · "))
    img.alt = [d.kind, ...d.labels].filter(Boolean).join(" · ");
  img.dataset.drawing = JSON.stringify(d);
}
export function DrawingEditor({
  initial,
  target,
  cmd,
  close,
  sync,
  el,
  notice,
}) {
  const [kind, select] = useState(initial.kind),
    [text, write] = useState(initial.labels.join("\n")),
    [colors, palette] = useState({
      fill: initial.fill,
      ink: initial.ink,
      outline: initial.outline,
    });
  const single = shapes.includes(kind);
  const model = useMemo(
    () =>
      parseDrawing(
        JSON.stringify({
          kind,
          ...colors,
          labels: single
            ? [text]
            : text
                .split("\n")
                .map((t) => t.trim())
                .filter(Boolean),
        }),
      ),
    [kind, text, colors],
  );
  const src = useMemo(() => (model ? renderDrawing(model) : ""), [model]);
  function apply() {
    if (!model) return;
    if (target) {
      if (!el.current.contains(target))
        return notice("Select the drawing again");
      setDrawing(target, model);
      sync();
    } else cmd("insertHTML", drawingImage(model));
    close();
  }
  return createPortal(
    <div
      className="wxShade"
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      <section
        className="wxDialog drawingDialog"
        role="dialog"
        aria-label="Drawing editor"
      >
        <header>
          <h2>{target ? "Edit drawing" : "Insert diagram"}</h2>
          <button onClick={close}>Cancel</button>
        </header>
        <div className="drawingPreview">
          {src ? (
            <img src={src} alt="Drawing preview" />
          ) : (
            <p>Use two to eight lines, up to 48 characters each.</p>
          )}
        </div>
        <div className="drawingControls">
          <label>
            Layout
            <select
              aria-label="Drawing layout"
              value={kind}
              onChange={(e) => select(e.target.value)}
            >
              {(single ? shapes : diagrams).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          {single ? (
            <label>
              Label
              <input
                maxLength={48}
                value={text}
                onChange={(e) => write(e.target.value)}
              />
            </label>
          ) : (
            <label>
              One step per line
              <textarea
                aria-label="Diagram steps"
                value={text}
                rows={5}
                maxLength={500}
                onChange={(e) => write(e.target.value)}
              />
            </label>
          )}
          <div className="row">
            {Object.entries(colors).map(([key, val]) => (
              <label key={key}>
                {key}
                <input
                  type="color"
                  value={val as string}
                  onChange={(e) =>
                    palette({ ...colors, [key]: e.target.value })
                  }
                />
              </label>
            ))}
          </div>
          <button className="primary" disabled={!model} onClick={apply}>
            {target ? "Save drawing" : "Insert diagram"}
          </button>
        </div>
      </section>
    </div>,
    document.body,
  );
}
export function NewDiagram({ cmd, notice }) {
  const [open, show] = useState(false);
  return (
    <>
      {open && (
        <DrawingEditor
          {...{ cmd, notice }}
          initial={defaultDrawing("Process")}
          target={null}
          close={() => show(false)}
          el={null}
          sync={null}
        />
      )}
      <button
        className="wrAction"
        title="Diagram gallery"
        aria-label="Diagram gallery"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => show(true)}
      >
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
        >
          <path d="M12 8v4H5v4m7-4h7v4" />
          <rect x="8" y="2" width="8" height="6" rx="1" />
          <rect x="1" y="16" width="8" height="6" rx="1" />
          <rect x="15" y="16" width="8" height="6" rx="1" />
        </svg>
        <span>Diagram gallery</span>
      </button>
    </>
  );
}
