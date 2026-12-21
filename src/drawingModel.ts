import JSZip from "jszip";
export const shapes = [
  "Rectangle",
  "Oval",
  "Diamond",
  "Arrow",
  "Triangle",
  "Hexagon",
  "Star",
  "Heart",
  "Cloud",
  "Callout",
  "Chevron",
  "Parallelogram",
];
export const diagrams = ["Process", "Cycle", "Hierarchy", "Timeline", "Matrix"];
export type Drawing = {
  kind: string;
  labels: string[];
  fill: string;
  outline: string;
  ink: string;
};
export const defaultDrawing = (kind: string): Drawing => ({
  kind,
  labels: shapes.includes(kind) ? [""] : ["Plan", "Create", "Review"],
  fill: "#225aba",
  outline: "#163c82",
  ink: "#ffffff",
});
export function parseDrawing(raw: string): Drawing | null {
  if (!raw || raw.length > 4096) return null;
  try {
    const { kind, labels, fill, outline, ink } = JSON.parse(raw);
    if (
      ![...shapes, ...diagrams].includes(kind) ||
      ![fill, outline, ink].every(
        (c) => typeof c === "string" && /^#[a-f0-9]{6}$/i.test(c),
      ) ||
      !Array.isArray(labels) ||
      !labels.every(
        (t) =>
          typeof t === "string" && t.length <= 48 && !/[\u0000-\u001f]/.test(t),
      )
    )
      return null;
    if (
      shapes.includes(kind)
        ? labels.length !== 1
        : labels.length < 2 ||
          labels.length > 8 ||
          labels.some((t) => !t.trim())
    )
      return null;
    return { kind, labels, fill, outline, ink };
  } catch {
    return null;
  }
}
const ns = "urn:omega-office:writer:drawing:1";
export function readDrawing(node: Element) {
  return parseDrawing(
    node.getElementsByTagNameNS(ns, "drawingData")[0]?.textContent,
  );
}
// Keep the PNG usable in readers which ignore the optional DrawingML extension.
export async function saveDrawings(blob: Blob, items: Map<string, Drawing>) {
  if (!items.size) return blob;
  const zip = await JSZip.loadAsync(blob),
    file = "word/document.xml";
  const xml = new DOMParser().parseFromString(
    await zip.file(file).async("string"),
    "application/xml",
  );
  for (const drawing of xml.getElementsByTagNameNS("*", "drawing")) {
    const key = drawing
      .getElementsByTagNameNS("*", "docPr")[0]
      ?.getAttribute("name");
    const value = items.get(key),
      blip = drawing.getElementsByTagNameNS("*", "blip")[0];
    if (!value || !blip) continue;
    const list =
      blip.getElementsByTagNameNS(blip.namespaceURI, "extLst")[0] ||
      blip.appendChild(xml.createElementNS(blip.namespaceURI, "a:extLst"));
    const ext = list.appendChild(
      xml.createElementNS(blip.namespaceURI, "a:ext"),
    );
    ext.setAttribute("uri", "{05166D0A-2DDE-4F7E-AEDA-B063C62ABAD8}");
    ext.appendChild(xml.createElementNS(ns, "ow:drawingData")).textContent =
      JSON.stringify(value);
  }
  zip.file(file, new XMLSerializer().serializeToString(xml));
  return zip.generateAsync({ type: "blob", compression: "DEFLATE" });
}
export function renderDrawing(d: Drawing) {
  const { kind, labels } = d,
    n = labels.length,
    single = shapes.includes(kind);
  const canvas = document.createElement("canvas"),
    c = canvas.getContext("2d");
  const cols = Math.ceil(n / 2);
  const width = single ? 440 : 1080,
    height = single
      ? 260
      : kind === "Cycle"
        ? 720
        : kind === "Hierarchy"
          ? 480
          : kind === "Matrix"
            ? 440
            : kind === "Timeline"
              ? 370
              : 250;
  canvas.width = width;
  canvas.height = height;
  c.lineWidth = 4;
  c.lineJoin = "round";
  c.strokeStyle = d.outline;
  c.textAlign = "center";
  c.textBaseline = "middle";
  function line(points: number[][], arrow = false) {
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    c.stroke();
    if (!arrow) return;
    const [x, y] = points.at(-1),
      [a, b] = points.at(-2);
    c.save();
    c.translate(x, y);
    c.rotate(Math.atan2(y - b, x - a));
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(-15, -9);
    c.lineTo(-15, 9);
    c.fillStyle = d.outline;
    c.fill();
    c.restore();
  }
  function box(x, y, w, h, t, shape = "Rectangle") {
    c.save();
    c.translate(x, y);
    c.beginPath();
    c.fillStyle = d.fill;
    const polygon = (pts: number[][]) =>
      pts.forEach(([u, v]) => c.lineTo((u * w) / 2, (v * h) / 2));
    switch (shape) {
      case "Oval":
        c.ellipse(0, 0, w / 2, h / 2, 0, 0, 2 * Math.PI);
        break;
      case "Diamond":
        polygon([
          [0, -1],
          [1, 0],
          [0, 1],
          [-1, 0],
        ]);
        break;
      case "Triangle":
        polygon([
          [0, -1],
          [1, 1],
          [-1, 1],
        ]);
        break;
      case "Hexagon":
        polygon([
          [-1, 0],
          [-0.62, -1],
          [0.62, -1],
          [1, 0],
          [0.62, 1],
          [-0.62, 1],
        ]);
        break;
      case "Chevron":
        polygon([
          [-1, -1],
          [0.55, -1],
          [1, 0],
          [0.55, 1],
          [-1, 1],
          [-0.55, 0],
        ]);
        break;
      case "Arrow":
        polygon([
          [-1, -0.48],
          [0.3, -0.48],
          [0.3, -1],
          [1, 0],
          [0.3, 1],
          [0.3, 0.48],
          [-1, 0.48],
        ]);
        break;
      case "Star":
        for (let i = 0; i < 10; i++) {
          const a = (i * Math.PI) / 5,
            r = i % 2 ? 0.49 : 1;
          polygon([[r * Math.sin(a), -r * Math.cos(a)]]);
        }
        break;
      case "Parallelogram":
        polygon([
          [-1, 1],
          [-0.65, -1],
          [1, -1],
          [0.65, 1],
        ]);
        break;
      case "Callout":
        polygon([
          [-1, -1],
          [1, -1],
          [1, 0.58],
          [-0.1, 0.58],
          [-0.65, 1],
          [-0.46, 0.58],
          [-1, 0.58],
        ]);
        break;
      case "Heart":
        c.moveTo(0, 115);
        c.bezierCurveTo(-390, -85, -90, -166, 0, -65);
        c.bezierCurveTo(90, -166, 390, -85, 0, 115);
        break;
      case "Cloud":
        c.moveTo(-130, 85);
        c.bezierCurveTo(-235, 85, -235, -55, -125, -48);
        c.bezierCurveTo(-110, -140, 35, -136, 60, -75);
        c.bezierCurveTo(146, -106, 175, -26, 158, -12);
        c.bezierCurveTo(235, -4, 219, 85, 135, 85);
        break;
      default:
        c.roundRect(-w / 2, -h / 2, w, h, Math.min(19, h / 4));
    }
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = d.ink;
    const limit =
      w *
      (single ? (["Triangle", "Star"].includes(shape) ? 0.39 : 0.62) : 0.87);
    const lines = [];
    c.font = "600 " + (single ? 32 : 26) + "px Segoe UI, Arial";
    let row = "";
    for (const word of t.split(/\s+/)) {
      if (
        row &&
        c.measureText(row + " " + word).width > limit &&
        lines.length < 2
      ) {
        lines.push(row);
        row = "";
      }
      row += (row ? " " : "") + word;
    }
    lines.push(row);
    lines.forEach((l, i) =>
      c.fillText(
        l,
        shape === "Arrow" ? -28 : 0,
        (i - (lines.length - 1) / 2) * 29 +
          (shape === "Triangle" ? 40 : shape === "Callout" ? -22 : 0),
        limit,
      ),
    );
    c.restore();
  }
  if (single) box(220, 130, 418, 238, labels[0], kind);
  if (kind === "Process" || kind === "Timeline") {
    const step = width / n;
    if (kind === "Timeline")
      line(
        [
          [20, 185],
          [1060, 185],
        ],
        true,
      );
    labels.forEach((t, i) => {
      const x = step * (i + 0.5);
      if (kind === "Process" && i < n - 1)
        line(
          [
            [x + step / 2 - 20, 125],
            [x + step / 2 + 17, 125],
          ],
          true,
        );
      if (kind === "Timeline") {
        line([
          [x, 185],
          [x, i % 2 ? 235 : 135],
        ]);
        c.beginPath();
        c.arc(x, 185, 10, 0, 2 * Math.PI);
        c.fillStyle = d.outline;
        c.fill();
      }
      box(x, kind === "Process" ? 125 : i % 2 ? 292 : 78, step - 40, 114, t);
    });
  }
  if (kind === "Matrix")
    labels.forEach((t, i) =>
      box(
        (((i % cols) + 0.5) * width) / cols,
        i < cols ? 110 : 330,
        width / cols - 22,
        196,
        t,
      ),
    );
  if (kind === "Hierarchy") {
    const step = width / (n - 1);
    labels.slice(1).forEach((t, i) => {
      const x = (i + 0.5) * step;
      line(
        [
          [540, 150],
          [540, 227],
          [x, 227],
          [x, 300],
        ],
        true,
      );
      box(x, 370, step - 20, 138, t);
    });
    box(540, 88, 420, 132, labels[0]);
  }
  if (kind === "Cycle") {
    const points = labels.map((_, i) => [
      540 + 388 * Math.sin((i * 2 * Math.PI) / n),
      360 - 276 * Math.cos((i * 2 * Math.PI) / n),
    ]);
    points.forEach(([x, y], i) => {
      const [a, b] = points[(i + 1) % n];
      const f = Math.max(Math.abs(a - x) / 125, Math.abs(b - y) / 62);
      const dx = (a - x) / f,
        dy = (b - y) / f;
      line(
        [
          [x + dx, y + dy],
          [a - dx, b - dy],
        ],
        true,
      );
    });
    points.forEach(([x, y], i) => box(x, y, 232, 112, labels[i]));
  }
  return canvas.toDataURL();
}
