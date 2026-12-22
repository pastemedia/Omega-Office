import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Crop,
  RotateCw,
  FlipHorizontal,
  Trash2,
  X,
  Keyboard,
} from "lucide-react";
import { bitmap, canvas, dataURL } from "./model";
import "./pictureFormat.css";

export const isPhoto = (f: File) => /^image\/(png|jpeg|webp)$/.test(f.type);
export async function readPhoto(f: File) {
  if (!isPhoto(f) || f.size > 12000000)
    throw Error("Choose a PNG, JPEG or WebP picture up to 12 MB.");
  const src = await dataURL(f),
    img = await bitmap(src);
  return { src, w: img.naturalWidth, h: img.naturalHeight, alt: f.name };
}
export function useEditorKeys(handle: (e: KeyboardEvent) => void) {
  useEffect(() => {
    const run = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        document.querySelector("dialog[open],.historyDialog,.present")
      )
        return;
      handle(e);
    };
    window.addEventListener("keydown", run);
    return () => window.removeEventListener("keydown", run);
  });
}
export function usePhotoDrop(
  insert: (
    files: File[],
    point?: { x: number; y: number; target: Element },
  ) => void,
  notice,
) {
  const picker = useRef<HTMLInputElement>(null);
  const add = async (files: File[], point?) => {
    try {
      await insert(files, point);
    } catch (e) {
      notice(e.message || "Cannot insert picture");
    }
  };
  useEditorKeys((e) => {
    if ((e.metaKey || e.ctrlKey) && e.altKey && e.code === "KeyI") {
      e.preventDefault();
      picker.current?.click();
    }
  });
  useEffect(() => {
    function drop(e: DragEvent) {
      const files = Array.from(e.dataTransfer.files);
      if (!files.some(isPhoto)) return;
      e.preventDefault();
      e.stopPropagation();
      if (document.querySelector("dialog[open],.historyDialog,.present"))
        return;
      if (!files.every(isPhoto))
        return notice("Drop pictures separately from documents.");
      add(files, { x: e.clientX, y: e.clientY, target: e.target as Element });
    }
    document.addEventListener("drop", drop, true);
    return () => document.removeEventListener("drop", drop, true);
  });
  return (
    <input
      hidden
      ref={picker}
      type="file"
      aria-label="Insert photos"
      multiple
      accept="image/jpeg,image/png,image/webp"
      onChange={(e) => {
        const files = Array.from(e.target.files);
        e.target.value = "";
        if (files.length) add(files);
      }}
    />
  );
}

const original = {
  left: 0,
  top: 0,
  right: 0,
  bottom: 0,
  brightness: 100,
  contrast: 100,
  saturation: 100,
  hue: 0,
  gray: 0,
  sepia: 0,
  angle: 0,
  flip: false,
};
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
function Modal({ title, close, children }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current;
    d.showModal();
    return () => d.close();
  }, []);
  return createPortal(
    <dialog
      ref={dialog}
      aria-label={title}
      className="pfModal"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <strong>{title}</strong>
        <button aria-label="Close dialog" onClick={close}>
          <X size={18} />
        </button>
      </header>
      {children}
    </dialog>,
    document.body,
  );
}
export function ShortcutHelp({ close, type }) {
  const entries = [
    ["Ctrl + N", "New project in this editor"],
    ["Ctrl + O", "Open file"],
    ["Ctrl + S", "Save Omega project"],
    ["Ctrl + Shift + S", "Export options"],
    ["Ctrl + Z / Y", "Undo / redo"],
    ["Ctrl + Alt + I", "Insert pictures"],
    ["Ctrl + Alt + F", "Format selected picture"],
    ["F1", "Keyboard shortcuts"],
  ];
  if (type !== 3)
    entries.push(
      ["Ctrl + P", "Print"],
      ["Resize handle + arrows", "Resize picture by 10%"],
    );
  entries.push(
    ...[
      [
        ["Ctrl + B / I / U", "Bold / italic / underline"],
        ["Ctrl + F / H", "Find / replace"],
        ["Ctrl + Enter", "Insert page break"],
        ["Ctrl + L / E / R / J", "Left / center / right / justify"],
      ],
      [
        ["Ctrl + B / I / U", "Bold / italic / underline"],
        ["Ctrl + F / H", "Find / replace"],
        ["Ctrl + D", "Fill down in a range"],
      ],
      [
        ["Ctrl + M", "Insert slide"],
        ["Ctrl + D", "Duplicate selected object"],
        ["Arrow keys", "Move selected object (Shift for 10 units)"],
        ["Delete", "Remove selected object"],
        ["F5 / Shift + F5", "Present from start / current slide"],
      ],
      [
        ["Space", "Play or pause"],
        ["Left / Right", "Previous / next scene"],
      ],
    ][type],
  );
  return (
    <Modal title="Keyboard shortcuts" close={close}>
      <div className="pfKeys">
        {entries.map(([key, label]) => (
          <div key={key}>
            <span>{label}</span>
            <kbd>{key}</kbd>
          </div>
        ))}
      </div>
    </Modal>
  );
}
export function HelpButton({ open }) {
  return (
    <button
      onClick={open}
      title="Keyboard shortcuts (F1)"
      aria-label="Keyboard shortcuts"
    >
      <Keyboard size={18} />
    </button>
  );
}

function FormatDialog({ src, apply, close }) {
  const [v, set] = useState(original),
    [err, error] = useState(""),
    [busy, working] = useState(false);
  const patch = (o) => set((old) => ({ ...old, ...o }));
  const drag = useRef(null);
  const filter =
    "brightness(" +
    v.brightness +
    "%) contrast(" +
    v.contrast +
    "%) saturate(" +
    v.saturation +
    "%) hue-rotate(" +
    v.hue +
    "deg) grayscale(" +
    v.gray +
    "%) sepia(" +
    v.sepia +
    "%)";
  const width = 100 - v.left - v.right,
    height = 100 - v.top - v.bottom;
  async function commit() {
    working(true);
    error("");
    try {
      const img = await bitmap(src),
        w = Math.max(1, Math.round((img.width * width) / 100)),
        h = Math.max(1, Math.round((img.height * height) / 100));
      if (w * h > 32000000 || Math.max(w, h) > 16384)
        throw Error("Crop to a smaller area before applying.");
      const out = v.angle % 180 ? canvas(h, w) : canvas(w, h),
        ctx = out.getContext("2d");
      ctx.translate(out.width / 2, out.height / 2);
      ctx.rotate((v.angle * Math.PI) / 180);
      ctx.scale(v.flip ? -1 : 1, 1);
      ctx.filter = filter;
      ctx.drawImage(
        img,
        (img.width * v.left) / 100,
        (img.height * v.top) / 100,
        w,
        h,
        -w / 2,
        -h / 2,
        w,
        h,
      );
      const url = out.toDataURL("image/png");
      if (url.length > 16000000 || !url.startsWith("data:image/png"))
        throw Error("The result is too large. Reduce the crop area.");
      apply(url, out.width / out.height);
      close();
    } catch (e) {
      error(e.message);
      working(false);
    }
  }
  function slider(key, label, min = 0, max = 100) {
    return (
      <label key={key}>
        {label}
        <input
          type="range"
          aria-label={label}
          min={min}
          max={max}
          value={v[key]}
          onChange={(e) => patch({ [key]: +e.target.value })}
        />
        <output>
          {v[key]}
          {key === "hue" ? "°" : "%"}
        </output>
      </label>
    );
  }
  return (
    <Modal title="Picture Format" close={close}>
      <div className="pfBody">
        <div className="pfPreview">
          <div
            className="pfSource"
            onPointerDown={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              const point = {
                x: (100 * (e.clientX - box.left)) / box.width,
                y: (100 * (e.clientY - box.top)) / box.height,
              };
              drag.current = {
                ...point,
                box,
                v,
                mode: (e.target as HTMLElement).dataset.handle || "draw",
              };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d) return;
              let x = clamp(
                  Math.round((100 * (e.clientX - d.box.left)) / d.box.width),
                  0,
                  100,
                ),
                y = clamp(
                  Math.round((100 * (e.clientY - d.box.top)) / d.box.height),
                  0,
                  100,
                );
              const a = d.v;
              if (d.mode === "move") {
                const dx = clamp(Math.round(x - d.x), -a.left, a.right),
                  dy = clamp(Math.round(y - d.y), -a.top, a.bottom);
                patch({
                  left: a.left + dx,
                  right: a.right - dx,
                  top: a.top + dy,
                  bottom: a.bottom - dy,
                });
                return;
              }
              const ox =
                d.mode === "draw"
                  ? Math.round(d.x)
                  : d.mode.includes("l")
                    ? 100 - a.right
                    : a.left;
              const oy =
                d.mode === "draw"
                  ? Math.round(d.y)
                  : d.mode.includes("t")
                    ? 100 - a.bottom
                    : a.top;
              if (Math.abs(ox - x) >= 2 && Math.abs(oy - y) >= 2)
                patch({
                  left: Math.min(x, ox),
                  right: 100 - Math.max(x, ox),
                  top: Math.min(y, oy),
                  bottom: 100 - Math.max(y, oy),
                });
            }}
            onLostPointerCapture={() => (drag.current = null)}
          >
            <img
              alt="Crop source"
              draggable={false}
              src={src}
              style={{ filter }}
            />
            <div
              className="pfCrop"
              data-handle={width === 100 && height === 100 ? "draw" : "move"}
              style={{
                left: v.left + "%",
                top: v.top + "%",
                width: width + "%",
                height: height + "%",
              }}
            >
              {["tl", "tr", "bl", "br"].map((k) => (
                <i key={k} data-handle={k} />
              ))}
            </div>
          </div>
          <small>Drag to crop. Move the box or drag a corner.</small>
          <div className="pfResult">
            <img
              alt="Result preview"
              src={src}
              style={{
                filter,
                clipPath:
                  "inset(" +
                  v.top +
                  "% " +
                  v.right +
                  "% " +
                  v.bottom +
                  "% " +
                  v.left +
                  "%)",
                transform:
                  "rotate(" +
                  v.angle +
                  "deg) scaleX(" +
                  (v.flip ? -1 : 1) +
                  ")",
              }}
            />
          </div>
        </div>
        <div className="pfControls">
          <b>Crop</b>
          {slider("left", "Left crop", 0, 98 - v.right)}
          {slider("right", "Right crop", 0, 98 - v.left)}
          {slider("top", "Top crop", 0, 98 - v.bottom)}
          {slider("bottom", "Bottom crop", 0, 98 - v.top)}
          <b>Color</b>
          {slider("brightness", "Brightness", 0, 200)}
          {slider("contrast", "Contrast", 0, 200)}
          {slider("saturation", "Saturation", 0, 200)}
          {slider("hue", "Hue", -180, 180)}
          {slider("gray", "Grayscale")}
          {slider("sepia", "Sepia")}
          <div>
            <button onClick={() => patch({ angle: (v.angle + 90) % 360 })}>
              <RotateCw size={16} />
              Rotate
            </button>
            <button
              aria-pressed={v.flip}
              onClick={() => patch({ flip: !v.flip })}
            >
              <FlipHorizontal size={16} />
              Flip
            </button>
          </div>
        </div>
      </div>
      {err && <p role="alert">{err}</p>}
      <footer>
        <button onClick={() => set(original)}>Reset</button>
        <div className="grow" />
        <button onClick={close}>Cancel</button>
        <button disabled={busy} className="primary" onClick={commit}>
          Apply picture
        </button>
      </footer>
    </Modal>
  );
}
export function PictureTools({
  src,
  apply,
  remove = null,
  target = null,
  resize = null,
  dismiss = null,
}) {
  const [editing, show] = useState(false),
    [rect, position] = useState<DOMRect>(null);
  const [factor, scale] = useState(1),
    drag = useRef(null);
  useEffect(() => {
    if (!target) return;
    const node = target();
    if (!node) {
      position(null);
      return;
    }
    function measure() {
      const next = node.isConnected ? node.getBoundingClientRect() : null;
      position((prev) =>
        prev?.x === next?.x &&
        prev?.y === next?.y &&
        prev?.width === next?.width &&
        prev?.height === next?.height
          ? prev
          : next,
      );
    }
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    measure();
    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
    };
  }, [target]);
  useEditorKeys((e) => {
    if ((e.ctrlKey || e.metaKey) && e.altKey && e.code === "KeyF") {
      e.preventDefault();
      show(true);
    }
    if (e.key === "Escape") dismiss?.();
  });
  const controls = (
    <>
      <button
        title="Crop and adjust picture (Ctrl+Alt+F)"
        onClick={() => show(true)}
      >
        <Crop size={16} />
        Picture Format
      </button>
      {remove && (
        <button title="Delete picture" onClick={remove}>
          <Trash2 size={16} />
        </button>
      )}
      {dismiss && (
        <button title="Deselect picture" onClick={dismiss}>
          <X size={15} />
        </button>
      )}
    </>
  );
  return (
    <>
      {!target
        ? controls
        : rect &&
          rect.width > 0 &&
          rect.bottom > 0 &&
          rect.top < innerHeight &&
          createPortal(
            <>
              <div
                className="pfOutline"
                style={{
                  left: rect.left,
                  top: rect.top,
                  width: rect.width * factor,
                  height: rect.height * factor,
                }}
              >
                <button
                  className="pfResize"
                  title="Drag to resize picture"
                  aria-label="Resize picture"
                  onKeyDown={(e) => {
                    if (
                      ![
                        "ArrowLeft",
                        "ArrowRight",
                        "ArrowDown",
                        "ArrowUp",
                      ].includes(e.key)
                    )
                      return;
                    e.stopPropagation();
                    e.preventDefault();
                    resize(
                      ["ArrowRight", "ArrowUp"].includes(e.key) ? 1.1 : 1 / 1.1,
                    );
                  }}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    drag.current = { x: e.clientX, y: e.clientY };
                    e.currentTarget.setPointerCapture(e.pointerId);
                  }}
                  onPointerMove={(e) => {
                    if (!drag.current) return;
                    const dx = (e.clientX - drag.current.x) / rect.width,
                      dy = (e.clientY - drag.current.y) / rect.height;
                    scale(
                      clamp(
                        1 + (Math.abs(dx) > Math.abs(dy) ? dx : dy),
                        Math.min(1, 12 / rect.width),
                        10,
                      ),
                    );
                  }}
                  onPointerCancel={() => {
                    drag.current = null;
                    scale(1);
                  }}
                  onPointerUp={() => {
                    if (drag.current) resize(factor);
                    drag.current = null;
                    scale(1);
                  }}
                />
              </div>
              <div
                className="pfBar"
                style={{
                  left: clamp(rect.left, 4, innerWidth - 270),
                  top:
                    rect.top > 53
                      ? rect.top - 46
                      : Math.min(innerHeight - 48, rect.bottom + 6),
                }}
              >
                {controls}
              </div>
            </>,
            document.body,
          )}
      {editing && (
        <FormatDialog src={src} apply={apply} close={() => show(false)} />
      )}
    </>
  );
}
