import { slideSize } from "./slideSize";
import DOMPurify from "dompurify";
export const apps = ["Writer", "Sheets", "Slides", "Video"];
export const nouns = ["Document", "Spreadsheet", "Presentation", "Movie"];
export const colors = ["#137aff", "#0ca862", "#ee7915", "#914cf4"];
export const uid = () => crypto.randomUUID();
export const clean = (s: string) =>
  DOMPurify.sanitize(s, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: [
      "style",
      "input",
      "button",
      "form",
      "video",
      "audio",
      "link",
      "iframe",
    ],
    FORBID_ATTR: ["id", "name"],
  });
export function download(name: string, b: Blob) {
  if (window.office)
    return b
      .arrayBuffer()
      .then((a) => window.office.save(name, new Uint8Array(a)));
  const a = document.createElement("a");
  a.href = URL.createObjectURL(b);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export const dataURL = (file: Blob) =>
  new Promise<string>((ok, bad) => {
    let r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = bad;
    r.readAsDataURL(file);
  });
export function bitmap(src: string) {
  let img = new Image();
  img.src = src;
  return img.decode().then(() => img);
}
export function canvas(w = 960, h = 540) {
  let c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}
export function landscape(mode = 0) {
  const c = canvas(1440, 810),
    x = c.getContext("2d")!;
  const palette = [
    ["#a2d6ec", "#ffe8bd", "#ecad82", "#bd6963", "#833f51", "#402739"],
    ["#76b1cf", "#fff5d4", "#83b3ac", "#478d91", "#20616a", "#0a3546"],
    ["#bbb4ed", "#ffd8cc", "#ad87cd", "#8458ae", "#553886", "#26224f"],
  ][mode];
  let g = x.createLinearGradient(0, 0, 0, 500);
  g.addColorStop(0, palette[0]);
  g.addColorStop(1, palette[1]);
  x.fillStyle = g;
  x.fillRect(0, 0, 1440, 810);
  x.fillStyle = "#fff6d7";
  x.beginPath();
  x.arc(990, 270, 102, 0, 7);
  x.fill();
  for (let i = 0; i < 4; i++) {
    x.fillStyle = palette[i + 2];
    x.beginPath();
    x.moveTo(0, 810);
    for (let a = 0; a <= 1440; a++)
      x.lineTo(
        a,
        375 +
          i * 111 +
          Math.sin(a / 248 + i * 3 + mode) * 90 +
          Math.sin(a / 78 + i) * 33 +
          Math.sin(a / 21) * 5 +
          Math.cos(a * 4) * 2,
      );
    x.lineTo(1440, 810);
    x.fill();
  }
  for (let a = 0; a < 1440; a += 8) {
    let h = 35 + 60 * Math.sin(a * 16) ** 2;
    let y = 685 + Math.cos(a / 190) * 80;
    x.fillStyle = palette[5];
    x.beginPath();
    x.moveTo(a - 31, y + 135);
    x.lineTo(a, y - h);
    x.lineTo(a + 31, y + 135);
    x.fill();
  }
  return c.toDataURL("image/jpeg", 0.91);
}
export function abstract() {
  const c = canvas(),
    x = c.getContext("2d")!;
  x.fillStyle = "#1928b5";
  x.fillRect(0, 0, 960, 540);
  for (let i = 0; i < 18; i++) {
    let g = x.createLinearGradient(500 + i * 12, 0, 900, 500);
    g.addColorStop(0, "#82f6ff");
    g.addColorStop(0.45, "#386fff");
    g.addColorStop(1, "#15139c");
    x.strokeStyle = g;
    x.lineWidth = 42;
    x.beginPath();
    x.ellipse(915, 460, 180 + i * 24, 400 + i * 5, i * 0.075, 0, 7);
    x.stroke();
  }
  return c.toDataURL();
}
export const textBox = (
  text = "New text",
  x = 70,
  y = 180,
  size = 52,
  color = "#182236",
) => ({ text, x, y, size, color, w: 780, h: size * 1.35 });
export const slide = () => ({ bg: "#ffffff", items: [] as any[] });
export const sheet = (name = "Sheet 1") => ({
  name,
  cells: {},
  styles: {},
  chart: "",
});
export const presets: any = {
  "Zoom in": [
    [0.5, 0.5, 1],
    [0.5, 0.5, 1.4],
  ],
  "Zoom out": [
    [0.5, 0.5, 1.4],
    [0.5, 0.5, 1],
  ],
  "Pan left": [
    [0.66, 0.5, 1.5],
    [0.34, 0.5, 1.5],
  ],
  "Pan right": [
    [0.34, 0.5, 1.5],
    [0.66, 0.5, 1.5],
  ],
  "Pan up": [
    [0.5, 0.67, 1.6],
    [0.5, 0.33, 1.6],
  ],
  "Pan down": [
    [0.5, 0.33, 1.6],
    [0.5, 0.67, 1.6],
  ],
  Diagonal: [
    [0.34, 0.34, 1.5],
    [0.66, 0.66, 1.5],
  ],
  Static: [
    [0.5, 0.5, 1],
    [0.5, 0.5, 1],
  ],
};
export const scene = (src: string, motion = "Zoom in") => ({
  src,
  motion,
  frames: presets[motion],
  duration: 5,
  caption: "",
  transition: "Dissolve",
  smooth: true,
});
export const project = (
  type: number,
  name = "Untitled " + nouns[type],
  data?: any,
) => ({
  id: uid(),
  type,
  name,
  data:
    data ??
    [
      { html: "<p><br></p>", margin: 70 },
      [sheet()],
      [slide()],
      { scenes: [], ratio: "16:9" },
    ][type],
  time: Date.now(),
  star: false,
});
export function examples() {
  let a = landscape(1),
    b = landscape(),
    d = landscape(2);
  let budget = {
    ...sheet("Budget"),
    chart: "Bar",
    cells: {
      A1: "Category",
      B1: "Budget",
      C1: "Spent",
      A2: "Design",
      A3: "Research",
      A4: "Travel",
      A5: "Marketing",
      A6: "Events",
      B2: 3200,
      B3: 1800,
      B4: 2500,
      B5: 4100,
      B6: 2800,
      C2: 2700,
      C3: 1200,
      C4: 2100,
      C5: 3600,
      C6: 1600,
      A7: "Total",
      B7: "=SUM(B2:B6)",
      C7: "=SUM(C2:C6)",
    },
  };
  return [
    project(2, "Studio Portfolio", [
      {
        bg: abstract(),
        items: [
          textBox("STUDIO   /   01", 66, 55, 18, "white"),
          textBox("Selected", 60, 166, 84, "white"),
          textBox("Work", 60, 250, 84, "white"),
          textBox("Design & Direction", 65, 453, 22, "white"),
        ],
      },
      { bg: a, items: [textBox("Field studies", 48, 398, 62, "white")] },
    ]),
    project(0, "Field Notes", {
      margin: 70,
      html:
        '<div style="letter-spacing:4px;font-size:13px;color:#247c72">JOURNAL &nbsp; / &nbsp; 01</div><h1 style="font:58px Georgia;margin:20px 0">Field Notes</h1><img width="100%" src="' +
        a +
        '"><h2>The quiet hills</h2><p>At first light we followed the ridge above the valley. Layers of green slowly emerged through the mist.</p>',
    }),
    project(1, "Project Budget", [budget]),
    project(3, "Golden Hour", {
      ratio: "16:9",
      scenes: [scene(b), scene(d, "Pan right"), scene(a, "Zoom out")],
    }),
  ];
}
export async function renderSlide(s: any, video = false) {
  const { width, height } = slideSize(s);
  const k = video
    ? Math.min(1920 / width, 1080 / height)
    : Math.min(2, 4096 / Math.max(width, height));
  const c = video
    ? canvas(1920, 1080)
    : canvas(Math.round(width * k), Math.round(height * k));
  const x = c.getContext("2d")!;
  if (video) {
    x.fillStyle = "black";
    x.fillRect(0, 0, c.width, c.height);
    x.translate((1920 - width * k) / 2, (1080 - height * k) / 2);
  }
  x.scale(k, k);
  x.beginPath();
  x.rect(0, 0, width, height);
  x.clip();
  if (s.bg.startsWith("data:"))
    x.drawImage(await bitmap(s.bg), 0, 0, width, height);
  else {
    x.fillStyle = s.bg;
    x.fillRect(0, 0, width, height);
  }
  for (let i of [...decoration(s), ...s.items]) {
    x.save();
    const cx = i.x + i.w / 2,
      cy = i.y + i.h / 2;
    x.translate(cx, cy);
    x.rotate(((i.rotate || 0) * Math.PI) / 180);
    x.scale(i.flipH ? -1 : 1, i.flipV ? -1 : 1);
    x.translate(-cx, -cy);
    x.fillStyle = i.color;
    if (i.src) x.drawImage(await bitmap(i.src), i.x, i.y, i.w, i.h);
    else if (i.shape) x.fillRect(i.x, i.y, i.w, i.h);
    else {
      x.font =
        (i.italic ? "italic " : "") +
        (i.bold === false ? "" : "bold ") +
        i.size +
        "px " +
        (i.font || "Arial") +
        ", Noto Sans Meetei Mayek, Noto Sans Bengali, Noto Sans Devanagari, Noto Sans Tamil, Noto Sans Gujarati, Noto Sans Gurmukhi, Noto Sans Kannada, Noto Sans Oriya, Noto Sans Telugu, Noto Sans Malayalam";
      x.textBaseline = "top";
      i.text.split("\n").forEach((line, k) => {
        const width = Math.min(i.w, x.measureText(line).width);
        const left =
          i.x +
          (i.align === "right" ? 1 : i.align === "center" ? 0.5 : 0) *
            (i.w - width);
        const y = i.y + 5 + k * i.size * 1.2;
        x.fillText(line, left, y, i.w);
        if (i.underline)
          x.fillRect(left, y + i.size, width, Math.max(1, i.size / 18));
      });
    }
    x.restore();
  }
  return c.toDataURL("image/png");
}
const db = new Promise<IDBDatabase>((resolve, reject) => {
  let r = indexedDB.open("OmegaOffice", 2);
  r.onupgradeneeded = () => {
    for (const store of ["projects", "recovery"])
      if (!r.result.objectStoreNames.contains(store))
        r.result.createObjectStore(store, { keyPath: "id" });
  };
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});
export async function library(
  op: "getAll" | "put" | "delete" | "recover" | "snapshot",
  value?: any,
) {
  const stores =
    op === "delete"
      ? ["projects", "recovery"]
      : [op === "snapshot" || op === "recover" ? "recovery" : "projects"];
  const t = (await db).transaction(
    stores,
    op === "getAll" || op === "recover" ? "readonly" : "readwrite",
    { durability: "strict" },
  );
  const s = t.objectStore(stores[0]);
  if (op === "delete") {
    const store = t.objectStore("recovery");
    store.delete(value);
    store.delete(versionRange(value));
  }
  // Rotate the prior checkpoint into history atomically, retaining three
  // automatic entries separately from user-named versions.
  if (op === "snapshot") {
    const prior = s.get(value.id);
    prior.onsuccess = () => {
      const old = prior.result;
      if (!old || !Number.isFinite(old.time) || old.time === value.time) return;
      const keys = s.getAllKeys(versionRange(value.id));
      keys.onsuccess = () => {
        const auto = keys.result.filter(
          (k) => Array.isArray(k) && k[3] === "auto",
        );
        for (const key of auto.slice(0, Math.max(0, auto.length - 2)))
          s.delete(key);
        s.put({
          id: [value.id, old.time, "Earlier checkpoint", "auto"],
          project: old,
        });
      };
    };
  }
  const r =
    op === "getAll"
      ? s.getAll()
      : op === "recover"
        ? s.get(value)
        : op === "delete"
          ? s.delete(value)
          : s.put(value);
  return new Promise<any>((resolve, reject) => {
    t.oncomplete = () => resolve(r.result);
    t.onabort = () => reject(t.error);
  });
}
// Compound keys keep named versions separate from the existing string checkpoint keys.
const versionRange = (id) => IDBKeyRange.bound([id], [id, []]);
export async function versions(id, op = "list", key?, entry?) {
  const tx = (await db).transaction(
    "recovery",
    op === "get" || op === "list" ? "readonly" : "readwrite",
    { durability: "strict" },
  );
  const s = tx.objectStore("recovery");
  const req =
    op === "list"
      ? s.getAllKeys(versionRange(id))
      : op === "add"
        ? s.add({
            id: [id, Date.now(), entry.title, uid()],
            project: entry.project,
          })
        : op === "delete"
          ? s.delete(key)
          : s.get(key);
  return new Promise<any>((resolve, reject) => {
    tx.onabort = () => reject(tx.error);
    tx.oncomplete = () => {
      const r: any = req.result;
      resolve(
        op === "list"
          ? r.reverse().map((key) => ({ key, time: key[1], title: key[2] }))
          : op === "get"
            ? r?.project
            : r,
      );
    };
  });
}
declare global {
  interface Window {
    office?: any;
  }
}
export function decoration(s) {
  const m = s.master;
  const { width, height } = slideSize(s);
  const artwork = s.hideArtwork ? [] : (s.artwork ?? []);
  if (!m || (m.hideFirst && m.first)) return artwork;
  return [
    ...artwork,
    m.footer && {
      x: 36,
      y: height - 42,
      w: Math.max(1, width - 140),
      h: 26,
      size: m.size ?? 16,
      font: m.font,
      color: m.color,
      text: m.footer,
    },
    m.number && {
      x: width - 72,
      y: height - 42,
      w: 60,
      h: 26,
      size: m.size ?? 16,
      font: m.font,
      color: m.color,
      text: String(m.number),
    },
  ].filter(Boolean);
}

// A restore must commit both stores or neither. Use add so even a key
// collision cannot replace an existing project or checkpoint.
export async function restoreLibrary(projects:any[], history:any[]) {
  const tx = (await db).transaction(["projects","recovery"], "readwrite", {durability:"strict"});
  return new Promise<void>((resolve,reject)=>{
    tx.oncomplete=()=>resolve();
    tx.onabort=()=>reject(Error("Restore failed. Check available storage. No copies were added."));
    try {
      for(const item of projects)tx.objectStore("projects").add(item);
      for(const item of history)tx.objectStore("recovery").add(item);
    } catch {
      // An earlier request may already have aborted the transaction.
      try { tx.abort(); } catch { /* onabort reports the failure */ }
    }
  });
}
