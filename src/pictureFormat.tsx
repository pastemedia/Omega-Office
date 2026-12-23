import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Crop,
  RotateCw,
  RotateCcw,
  FlipHorizontal,
  FlipVertical,
  Trash2,
  X,
  Keyboard,
  Undo2,
  Redo2,
  Upload,
} from "lucide-react";
import { bitmap, canvas, dataURL } from "./model";
import {
  applyMagicWand,
  drawAnnotations,
  WandClick,
  Annotation,
} from "./pictureEffects";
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

function hasPhotoDrag(e: DragEvent) {
  const dt = e.dataTransfer;
  if (!dt) return false;
  if (dt.files?.length) return Array.from(dt.files).some(isPhoto);
  if (dt.items?.length)
    return Array.from(dt.items).some(
      (item) => item.kind === "file" && /^image\/(png|jpeg|webp)$/.test(item.type),
    );
  return Array.from(dt.types || []).includes("Files");
}

export function usePhotoDrop(
  insert: (
    files: File[],
    point?: { x: number; y: number; target: Element },
  ) => void,
  notice,
) {
  const picker = useRef<HTMLInputElement>(null);
  const [dropping, setDropping] = useState(false);
  const depth = useRef(0);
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
    function enter(e: DragEvent) {
      if (!hasPhotoDrag(e)) return;
      if (document.querySelector("dialog[open],.historyDialog,.present"))
        return;
      depth.current++;
      setDropping(true);
    }
    function over(e: DragEvent) {
      if (!hasPhotoDrag(e)) return;
      if (document.querySelector("dialog[open],.historyDialog,.present"))
        return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
      setDropping(true);
    }
    function leave(e: DragEvent) {
      if (!depth.current) return;
      depth.current = Math.max(0, depth.current - 1);
      if (depth.current === 0 || (e.clientX === 0 && e.clientY === 0))
        setDropping(false);
    }
    function end() {
      depth.current = 0;
      setDropping(false);
    }
    function drop(e: DragEvent) {
      depth.current = 0;
      setDropping(false);
      const files = Array.from(e.dataTransfer?.files || []);
      if (!files.some(isPhoto)) return;
      e.preventDefault();
      e.stopPropagation();
      if (document.querySelector("dialog[open],.historyDialog,.present"))
        return;
      if (!files.every(isPhoto))
        return notice("Drop pictures separately from documents.");
      add(files, { x: e.clientX, y: e.clientY, target: e.target as Element });
    }
    document.addEventListener("dragenter", enter, true);
    document.addEventListener("dragover", over, true);
    document.addEventListener("dragleave", leave, true);
    document.addEventListener("dragend", end, true);
    document.addEventListener("drop", drop, true);
    return () => {
      document.removeEventListener("dragenter", enter, true);
      document.removeEventListener("dragover", over, true);
      document.removeEventListener("dragleave", leave, true);
      document.removeEventListener("dragend", end, true);
      document.removeEventListener("drop", drop, true);
    };
  });
  return (
    <>
      <input
        hidden
        ref={picker}
        type="file"
        aria-label="Insert photos"
        multiple
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          e.target.value = "";
          if (files.length) add(files);
        }}
      />
      {dropping &&
        createPortal(
          <div className="pfDropBanner" role="status" aria-live="polite">
            <Upload size={18} />
            <span>Drop PNG, JPEG, or WebP picture to insert</span>
          </div>,
          document.body,
        )}
    </>
  );
}

interface FormatState {
  left: number;
  top: number;
  right: number;
  bottom: number;
  brightness: number;
  contrast: number;
  saturation: number;
  hue: number;
  gray: number;
  sepia: number;
  blur: number;
  opacity: number;
  angle: number;
  straighten: number;
  flip: boolean;
  flipV: boolean;
  shadow: number;
  wandClicks: WandClick[];
  annotations: Annotation[];
}

const original: FormatState = {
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
  blur: 0,
  opacity: 100,
  angle: 0,
  straighten: 0,
  flip: false,
  flipV: false,
  shadow: 0,
  wandClicks: [],
  annotations: [],
};

const COLOR_PRESETS: Array<{ label: string; patch: Partial<FormatState> }> = [
  {
    label: "Original",
    patch: {
      brightness: 100,
      contrast: 100,
      saturation: 100,
      hue: 0,
      gray: 0,
      sepia: 0,
      blur: 0,
      opacity: 100,
    },
  },
  {
    label: "Vivid",
    patch: { brightness: 106, contrast: 114, saturation: 138, gray: 0, sepia: 0, hue: 0 },
  },
  {
    label: "Warm",
    patch: { brightness: 104, contrast: 105, saturation: 115, sepia: 24, hue: -6, gray: 0 },
  },
  {
    label: "Cool",
    patch: { brightness: 102, contrast: 106, saturation: 108, hue: 14, sepia: 0, gray: 0 },
  },
  {
    label: "B&W",
    patch: { brightness: 102, contrast: 118, saturation: 100, gray: 100, sepia: 0, hue: 0 },
  },
  {
    label: "Contrast",
    patch: { brightness: 100, contrast: 145, saturation: 110, gray: 0, sepia: 0, hue: 0 },
  },
  {
    label: "Vintage",
    patch: { brightness: 105, contrast: 92, saturation: 80, sepia: 52, hue: -4, gray: 0 },
  },
  {
    label: "Fade",
    patch: { brightness: 112, contrast: 84, saturation: 86, sepia: 8, gray: 0, hue: 0 },
  },
];

const ASPECT_PRESETS: Array<{ label: string; ratio: number | null }> = [
  { label: "Free", ratio: null },
  { label: "1:1", ratio: 1 },
  { label: "4:3", ratio: 4 / 3 },
  { label: "16:9", ratio: 16 / 9 },
  { label: "3:2", ratio: 3 / 2 },
  { label: "4:5", ratio: 4 / 5 },
  { label: "2:3", ratio: 2 / 3 },
];

const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(max, n));

function buildFilter(v: FormatState) {
  const parts = [
    `brightness(${v.brightness}%)`,
    `contrast(${v.contrast}%)`,
    `saturate(${v.saturation}%)`,
    `hue-rotate(${v.hue}deg)`,
    `grayscale(${v.gray}%)`,
    `sepia(${v.sepia}%)`,
  ];
  if (v.blur > 0) parts.push(`blur(${v.blur}px)`);
  return parts.join(" ");
}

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

function drawFormatted(
  img: HTMLImageElement,
  v: FormatState,
  maxEdge = 0,
): HTMLCanvasElement {
  const widthPct = Math.max(1, 100 - v.left - v.right);
  const heightPct = Math.max(1, 100 - v.top - v.bottom);
  const sx = (img.width * v.left) / 100;
  const sy = (img.height * v.top) / 100;
  const sw = Math.max(1, Math.round((img.width * widthPct) / 100));
  const sh = Math.max(1, Math.round((img.height * heightPct) / 100));

  const rightAngle = v.angle % 180 !== 0;
  const baseW = rightAngle ? sh : sw;
  const baseH = rightAngle ? sw : sh;
  const scaleFactor =
    maxEdge > 0 ? Math.min(1, maxEdge / Math.max(baseW, baseH)) : 1;
  const outW = Math.max(1, Math.round(baseW * scaleFactor));
  const outH = Math.max(1, Math.round(baseH * scaleFactor));

  const srcWork = canvas(Math.max(1, Math.round(img.width * (maxEdge > 0 ? Math.min(1, maxEdge / Math.max(img.width, img.height)) : 1))), Math.max(1, Math.round(img.height * (maxEdge > 0 ? Math.min(1, maxEdge / Math.max(img.width, img.height)) : 1))));
  const sCtx = srcWork.getContext("2d");
  sCtx.drawImage(img, 0, 0, srcWork.width, srcWork.height);
  if (v.wandClicks.length) {
    applyMagicWand(sCtx, srcWork.width, srcWork.height, v.wandClicks);
  }
  if (v.annotations.length) {
    drawAnnotations(sCtx, srcWork.width, srcWork.height, v.annotations);
  }

  const out = canvas(outW, outH);
  const ctx = out.getContext("2d");
  ctx.clearRect(0, 0, outW, outH);
  ctx.save();
  ctx.globalAlpha = clamp(v.opacity / 100, 0.05, 1);
  if (v.shadow > 0) {
    ctx.shadowColor = "rgba(15, 23, 42, 0.42)";
    ctx.shadowBlur = v.shadow * (maxEdge > 0 ? 0.6 : 1.4);
    ctx.shadowOffsetY = Math.round(v.shadow * (maxEdge > 0 ? 0.25 : 0.6));
  }
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate(((v.angle + v.straighten) * Math.PI) / 180);
  ctx.scale(v.flip ? -1 : 1, v.flipV ? -1 : 1);
  if (v.straighten !== 0) {
    const rad = Math.abs((v.straighten * Math.PI) / 180);
    const zoom = Math.max(
      Math.cos(rad) + (Math.sin(rad) * sw) / sh,
      Math.cos(rad) + (Math.sin(rad) * sh) / sw,
    );
    ctx.scale(zoom, zoom);
  }
  ctx.filter = buildFilter(v);
  const dw = sw * scaleFactor;
  const dh = sh * scaleFactor;
  const wScale = srcWork.width / img.width;
  const hScale = srcWork.height / img.height;
  ctx.drawImage(
    srcWork,
    sx * wScale,
    sy * hScale,
    sw * wScale,
    sh * hScale,
    -dw / 2,
    -dh / 2,
    dw,
    dh,
  );
  ctx.restore();
  return out;
}

function FormatDialog({ src, apply, close }) {
  const [v, set] = useState<FormatState>(original);
  const [past, setPast] = useState<FormatState[]>([]);
  const [future, setFuture] = useState<FormatState[]>([]);
  const [aspect, setAspect] = useState<number | null>(null);
  const [tool, setTool] = useState<"crop" | "wand" | "arrow" | "rect" | "ellipse" | "redact">("crop");
  const [wandTolerance, setWandTolerance] = useState(28);
  const [wandContiguous, setWandContiguous] = useState(true);
  const [strokeColor, setStrokeColor] = useState("#ef4444");
  const [activeTab, setActiveTab] = useState<"crop" | "color" | "transform">("crop");
  const [err, error] = useState("");
  const [busy, working] = useState(false);
  const [imgMeta, setImgMeta] = useState<{ img: HTMLImageElement; w: number; h: number } | null>(null);
  const previewCanvas = useRef<HTMLCanvasElement>(null);
  const sourceCanvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{
    x: number;
    y: number;
    box: DOMRect;
    v: FormatState;
    mode: string;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    let alive = true;
    bitmap(src)
      .then((img) => {
        if (alive) setImgMeta({ img, w: img.width, h: img.height });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [src]);

  const filter = buildFilter(v);
  const width = 100 - v.left - v.right;
  const height = 100 - v.top - v.bottom;
  const outW = imgMeta
    ? Math.max(
        1,
        Math.round(
          ((v.angle % 180 ? imgMeta.h * height : imgMeta.w * width) / 100),
        ),
      )
    : 0;
  const outH = imgMeta
    ? Math.max(
        1,
        Math.round(
          ((v.angle % 180 ? imgMeta.w * width : imgMeta.h * height) / 100),
        ),
      )
    : 0;

  useEffect(() => {
    const target = previewCanvas.current;
    if (!target || !imgMeta) return;
    const rendered = drawFormatted(imgMeta.img, v, 260);
    target.width = rendered.width;
    target.height = rendered.height;
    const ctx = target.getContext("2d");
    ctx.clearRect(0, 0, target.width, target.height);
    ctx.drawImage(rendered, 0, 0);

    const sc = sourceCanvas.current;
    if (!sc) return;
    if (!v.wandClicks.length && !v.annotations.length) {
      sc.width = 0;
      sc.height = 0;
      return;
    }
    const maxS = 520;
    const k = Math.min(1, maxS / Math.max(imgMeta.w, imgMeta.h));
    sc.width = Math.max(1, Math.round(imgMeta.w * k));
    sc.height = Math.max(1, Math.round(imgMeta.h * k));
    const sCtx = sc.getContext("2d");
    sCtx.clearRect(0, 0, sc.width, sc.height);
    sCtx.drawImage(imgMeta.img, 0, 0, sc.width, sc.height);
    if (v.wandClicks.length) {
      applyMagicWand(sCtx, sc.width, sc.height, v.wandClicks);
    }
    if (v.annotations.length) {
      drawAnnotations(sCtx, sc.width, sc.height, v.annotations);
    }
  }, [imgMeta, v]);

  const pushHistory = (snapshot: FormatState) => {
    setPast((p) => [...p.slice(-24), snapshot]);
    setFuture([]);
  };

  const patch = (o: Partial<FormatState>, record = false) => {
    set((old) => {
      if (record) pushHistory(old);
      return { ...old, ...o };
    });
  };

  function undo() {
    if (!past.length) return;
    const prev = past[past.length - 1];
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [v, ...f]);
    set(prev);
  }

  function redo() {
    if (!future.length) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setPast((p) => [...p, v]);
    set(next);
  }

  function applyAspect(ratio: number | null) {
    setAspect(ratio);
    if (!ratio || !imgMeta) return;
    const imgRatio = imgMeta.w / imgMeta.h;
    const cx = (v.left + (100 - v.right)) / 2;
    const cy = (v.top + (100 - v.bottom)) / 2;
    let wPct = width;
    let hPct = (wPct * imgRatio) / ratio;
    if (hPct > 100) {
      hPct = 100;
      wPct = (hPct * ratio) / imgRatio;
    }
    if (wPct > 100) {
      wPct = 100;
      hPct = (wPct * imgRatio) / ratio;
    }
    wPct = clamp(wPct, 2, 100);
    hPct = clamp(hPct, 2, 100);
    const left = clamp(Math.round(cx - wPct / 2), 0, Math.round(100 - wPct));
    const top = clamp(Math.round(cy - hPct / 2), 0, Math.round(100 - hPct));
    patch(
      {
        left,
        right: Math.round(100 - left - wPct),
        top,
        bottom: Math.round(100 - top - hPct),
      },
      true,
    );
  }

  async function commit() {
    working(true);
    error("");
    try {
      const img = imgMeta?.img || (await bitmap(src));
      const w = Math.max(1, Math.round((img.width * width) / 100));
      const h = Math.max(1, Math.round((img.height * height) / 100));
      if (w * h > 32000000 || Math.max(w, h) > 16384)
        throw Error("Crop to a smaller area before applying.");
      const out = drawFormatted(img, v, 0);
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement && e.target.type !== "range")
        return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      } else if (e.key === "Enter" && !busy) {
        e.preventDefault();
        commit();
      } else if (!mod && e.key.toLowerCase() === "r") {
        e.preventDefault();
        patch(
          { angle: (v.angle + (e.shiftKey ? 270 : 90)) % 360 },
          true,
        );
      } else if (!mod && e.key.toLowerCase() === "h") {
        e.preventDefault();
        patch({ flip: !v.flip }, true);
      } else if (!mod && e.key.toLowerCase() === "v") {
        e.preventDefault();
        patch({ flipV: !v.flipV }, true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function slider(
    key: keyof FormatState,
    label: string,
    min = 0,
    max = 100,
    unit = "%",
  ) {
    return (
      <label key={key}>
        <span>{label}</span>
        <input
          type="range"
          aria-label={label}
          min={min}
          max={max}
          value={v[key] as number}
          onPointerDown={() => pushHistory(v)}
          onChange={(e) => patch({ [key]: +e.target.value })}
        />
        <output>
          {v[key] as number}
          {unit}
        </output>
      </label>
    );
  }

  return (
    <Modal title="Picture Format" close={close}>
      <div className="pfBody">
        <div className="pfPreview">
          <div className="pfChips" aria-label="Picture edit tool" style={{ justifyContent: "center", marginBottom: 4 }}>
            {(
              [
                ["crop", "Crop"],
                ["wand", "Magic Wand"],
                ["arrow", "Arrow"],
                ["rect", "Rect"],
                ["ellipse", "Ellipse"],
                ["redact", "Redact"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={tool === id}
                className={tool === id ? "active" : ""}
                onClick={() => setTool(id)}
              >
                {label}
              </button>
            ))}
          </div>
          {tool === "wand" && (
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                Tol
                <input
                  type="range"
                  aria-label="Magic wand tolerance"
                  min={4}
                  max={100}
                  value={wandTolerance}
                  onChange={(e) => setWandTolerance(+e.target.value)}
                  style={{ width: 90 }}
                />
                {wandTolerance}
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                <input
                  type="checkbox"
                  checked={wandContiguous}
                  onChange={(e) => setWandContiguous(e.target.checked)}
                />
                Contiguous
              </label>
              {v.wandClicks.length > 0 && (
                <button
                  type="button"
                  style={{ fontSize: 11, padding: "2px 7px", minHeight: 0 }}
                  onClick={() => patch({ wandClicks: [] }, true)}
                >
                  Clear cutout
                </button>
              )}
            </div>
          )}
          {tool !== "crop" && tool !== "wand" && (
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
              {tool !== "redact" && (
                <label style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                  Color
                  <input
                    type="color"
                    aria-label="Annotation color"
                    value={strokeColor}
                    onChange={(e) => setStrokeColor(e.target.value)}
                    style={{ width: 28, height: 22, padding: 0, border: 0 }}
                  />
                </label>
              )}
              <span>Drag on image to draw {tool}</span>
              {v.annotations.length > 0 && (
                <button
                  type="button"
                  style={{ fontSize: 11, padding: "2px 7px", minHeight: 0 }}
                  onClick={() => patch({ annotations: [] }, true)}
                >
                  Clear marks
                </button>
              )}
            </div>
          )}
          <div
            className="pfSource"
            onPointerDown={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              const nx = clamp((e.clientX - box.left) / box.width, 0, 1);
              const ny = clamp((e.clientY - box.top) / box.height, 0, 1);
              if (tool === "wand") {
                e.preventDefault();
                patch(
                  {
                    wandClicks: [
                      ...v.wandClicks,
                      { x: nx, y: ny, tolerance: wandTolerance, contiguous: wandContiguous },
                    ],
                  },
                  true,
                );
                return;
              }
              if (tool !== "crop") {
                e.preventDefault();
                const startAnn: Annotation = {
                  kind: tool,
                  x1: nx,
                  y1: ny,
                  x2: nx,
                  y2: ny,
                  color: strokeColor,
                  size: 4,
                };
                drag.current = {
                  x: nx,
                  y: ny,
                  box,
                  v,
                  mode: "annotate",
                  moved: false,
                };
                patch({ annotations: [...v.annotations, startAnn] }, true);
                e.currentTarget.setPointerCapture(e.pointerId);
                return;
              }
              const point = {
                x: nx * 100,
                y: ny * 100,
              };
              drag.current = {
                ...point,
                box,
                v,
                mode: (e.target as HTMLElement).dataset.handle || "draw",
                moved: false,
              };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d) return;
              if (d.mode === "annotate") {
                const nx = clamp((e.clientX - d.box.left) / d.box.width, 0, 1);
                const ny = clamp((e.clientY - d.box.top) / d.box.height, 0, 1);
                set((old) => {
                  const list = old.annotations.slice();
                  if (!list.length) return old;
                  list[list.length - 1] = {
                    ...list[list.length - 1],
                    x2: nx,
                    y2: ny,
                  };
                  return { ...old, annotations: list };
                });
                return;
              }
              if (!d.moved) {
                pushHistory(d.v);
                d.moved = true;
              }
              const x = clamp(
                Math.round((100 * (e.clientX - d.box.left)) / d.box.width),
                0,
                100,
              );
              const y = clamp(
                Math.round((100 * (e.clientY - d.box.top)) / d.box.height),
                0,
                100,
              );
              const a = d.v;
              if (d.mode === "move") {
                const dx = clamp(Math.round(x - d.x), -a.left, a.right);
                const dy = clamp(Math.round(y - d.y), -a.top, a.bottom);
                patch({
                  left: a.left + dx,
                  right: a.right - dx,
                  top: a.top + dy,
                  bottom: a.bottom - dy,
                });
                return;
              }
              if (["t", "b", "l", "r"].includes(d.mode)) {
                const next: Partial<FormatState> = {};
                if (d.mode === "l") next.left = clamp(x, 0, 98 - a.right);
                if (d.mode === "r") next.right = clamp(100 - x, 0, 98 - a.left);
                if (d.mode === "t") next.top = clamp(y, 0, 98 - a.bottom);
                if (d.mode === "b") next.bottom = clamp(100 - y, 0, 98 - a.top);
                patch(next);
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
              let nx = x;
              let ny = y;
              if (aspect && imgMeta) {
                const imgRatio = imgMeta.w / imgMeta.h;
                const dx = Math.abs(nx - ox);
                const dy = (dx * imgRatio) / aspect;
                ny = oy + (ny >= oy ? dy : -dy);
                if (ny < 0 || ny > 100) {
                  ny = clamp(ny, 0, 100);
                  const ndx = (Math.abs(ny - oy) * aspect) / imgRatio;
                  nx = ox + (nx >= ox ? ndx : -ndx);
                }
                nx = clamp(Math.round(nx), 0, 100);
                ny = clamp(Math.round(ny), 0, 100);
              }
              if (Math.abs(ox - nx) >= 2 && Math.abs(oy - ny) >= 2)
                patch({
                  left: Math.min(nx, ox),
                  right: 100 - Math.max(nx, ox),
                  top: Math.min(ny, oy),
                  bottom: 100 - Math.max(ny, oy),
                });
            }}
            onLostPointerCapture={() => (drag.current = null)}
            onPointerUp={() => (drag.current = null)}
          >
            <img
              alt="Crop source"
              draggable={false}
              src={src}
              style={{
                filter,
                opacity: v.opacity / 100,
                visibility:
                  v.wandClicks.length || v.annotations.length
                    ? "hidden"
                    : "visible",
              }}
            />
            <canvas
              ref={sourceCanvas}
              aria-hidden="true"
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                pointerEvents: "none",
                filter,
                opacity: v.opacity / 100,
                display:
                  v.wandClicks.length || v.annotations.length
                    ? "block"
                    : "none",
              }}
            />
            {tool === "crop" && (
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
              <span className="pfThirds" aria-hidden="true" />
              {["tl", "tr", "bl", "br", "t", "b", "l", "r"].map((k) => (
                <i key={k} data-handle={k} />
              ))}
            </div>
            )}
          </div>
          <small>
            Drag to crop, move the box, or drag corners and edges. Shortcuts: R rotate, H/V flip, Enter apply.
          </small>
          <div className="pfResultWrap">
            <div className="pfResult">
              <canvas ref={previewCanvas} aria-label="Result preview" />
            </div>
            {imgMeta && (
              <div className="pfMeta">
                <span>
                  Output: <strong>{outW} × {outH} px</strong>
                </span>
                <span>
                  Original: {imgMeta.w} × {imgMeta.h} px
                </span>
                {(v.angle !== 0 || v.straighten !== 0) && (
                  <span>Rotation: {v.angle + v.straighten}°</span>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="pfControls">
          <div className="pfTabs" role="tablist" aria-label="Format sections">
            <button
              role="tab"
              aria-selected={activeTab === "crop"}
              className={activeTab === "crop" ? "active" : ""}
              onClick={() => setActiveTab("crop")}
            >
              Crop
            </button>
            <button
              role="tab"
              aria-selected={activeTab === "color"}
              className={activeTab === "color" ? "active" : ""}
              onClick={() => setActiveTab("color")}
            >
              Color
            </button>
            <button
              role="tab"
              aria-selected={activeTab === "transform"}
              className={activeTab === "transform" ? "active" : ""}
              onClick={() => setActiveTab("transform")}
            >
              Transform
            </button>
          </div>

          <div className="pfPanel">
            <b>Crop</b>
            <div className="pfChips" aria-label="Aspect ratio presets">
              {ASPECT_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  aria-pressed={aspect === p.ratio}
                  className={aspect === p.ratio ? "active" : ""}
                  onClick={() => applyAspect(p.ratio)}
                >
                  {p.label}
                </button>
              ))}
            </div>
            {slider("left", "Left crop", 0, 98 - v.right)}
            {slider("right", "Right crop", 0, 98 - v.left)}
            {slider("top", "Top crop", 0, 98 - v.bottom)}
            {slider("bottom", "Bottom crop", 0, 98 - v.top)}

            <b>Color</b>
            <div className="pfChips" aria-label="Color presets">
              {COLOR_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => patch(p.patch, true)}
                >
                  {p.label}
                </button>
              ))}
            </div>
            {slider("brightness", "Brightness", 0, 200)}
            {slider("contrast", "Contrast", 0, 200)}
            {slider("saturation", "Saturation", 0, 200)}
            {slider("hue", "Hue", -180, 180, "°")}
            {slider("gray", "Grayscale")}
            {slider("sepia", "Sepia")}
            {slider("blur", "Blur", 0, 12, "px")}
            {slider("opacity", "Opacity", 10, 100)}
            {slider("shadow", "Drop shadow", 0, 30, "px")}

            <b>Transform</b>
            {slider("straighten", "Straighten", -45, 45, "°")}
            <div className="pfTransformBtns">
              <button
                type="button"
                title="Rotate left (Shift+R)"
                onClick={() => patch({ angle: (v.angle + 270) % 360 }, true)}
              >
                <RotateCcw size={15} />
                Left
              </button>
              <button
                type="button"
                title="Rotate right (R)"
                onClick={() => patch({ angle: (v.angle + 90) % 360 }, true)}
              >
                <RotateCw size={15} />
                Rotate
              </button>
              <button
                type="button"
                title="Flip horizontally (H)"
                aria-pressed={v.flip}
                onClick={() => patch({ flip: !v.flip }, true)}
              >
                <FlipHorizontal size={15} />
                Flip H
              </button>
              <button
                type="button"
                title="Flip vertically (V)"
                aria-pressed={v.flipV}
                onClick={() => patch({ flipV: !v.flipV }, true)}
              >
                <FlipVertical size={15} />
                Flip V
              </button>
            </div>
          </div>
        </div>
      </div>
      {err && <p className="pfErr" role="alert">{err}</p>}
      <footer>
        <div className="pfFooterLeft">
          <button
            type="button"
            disabled={!past.length}
            title="Undo (Ctrl+Z)"
            aria-label="Undo format change"
            onClick={undo}
          >
            <Undo2 size={15} />
          </button>
          <button
            type="button"
            disabled={!future.length}
            title="Redo (Ctrl+Y)"
            aria-label="Redo format change"
            onClick={redo}
          >
            <Redo2 size={15} />
          </button>
          <button
            type="button"
            onClick={() => {
              pushHistory(v);
              set(original);
              setAspect(null);
            }}
          >
            Reset
          </button>
        </div>
        <div className="grow" />
        <button type="button" onClick={close}>Cancel</button>
        <button type="button" disabled={busy} className="primary" onClick={commit}>
          {busy ? "Applying…" : "Apply picture"}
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
  const [editing, show] = useState(false);
  const [rect, position] = useState<DOMRect>(null);
  const [factor, scale] = useState(1);
  const drag = useRef<{ x: number; y: number } | null>(null);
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
    const openOnDblClick = () => show(true);
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    measure();
    node.addEventListener("dblclick", openOnDblClick);
    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      node.removeEventListener("dblclick", openOnDblClick);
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
                {factor !== 1 && (
                  <span className="pfBadge" aria-live="polite">
                    {Math.round(rect.width * factor)} ×{" "}
                    {Math.round(rect.height * factor)} px ({Math.round(factor * 100)}%)
                  </span>
                )}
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
                    const dx = (e.clientX - drag.current.x) / rect.width;
                    const dy = (e.clientY - drag.current.y) / rect.height;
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
