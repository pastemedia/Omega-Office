import React, { useState } from "react";
const byte = (v: string) =>
  /^[0-9a-f]{2}$/i.test(v) ? parseInt(v, 16) / 255 : undefined;
// Word adjusts the lightness channel while retaining hue and saturation.
export function transform(rgb: string, tint: string, shade: string) {
  const t = byte(tint),
    s = byte(shade);
  if (t === undefined && s === undefined) return rgb;
  const channels = rgb.match(/../g).map(byte);
  const light = (Math.min(...channels) + Math.max(...channels)) / 2;
  const next = s !== undefined ? light * s : 1 - (1 - light) * t;
  const range = Math.min(light, 1 - light);
  return channels
    .map((c) => {
      const adjusted =
        next + (range ? ((c - light) * Math.min(next, 1 - next)) / range : 0);
      return Math.round(255 * adjusted)
        .toString(16)
        .padStart(2, "0");
    })
    .join("");
}

export const palette = {
  dk1: "000000",
  lt1: "FFFFFF",
  dk2: "24364A",
  lt2: "E7EDF4",
  accent1: "2367AA",
  accent2: "E37D36",
  accent3: "42836A",
  accent4: "7855A9",
  accent5: "278B9E",
  accent6: "C64560",
  hlink: "145AB5",
  folHlink: "764691",
};
export const defaultTheme = { ...palette, major: "Georgia", minor: "Arial" };
export const groups = [
  "wholeTable",
  "band1Vert",
  "band2Vert",
  "band1Horz",
  "band2Horz",
  "firstCol",
  "lastCol",
  "firstRow",
  "lastRow",
  "nwCell",
  "neCell",
  "swCell",
  "seCell",
];
export const aliases = {
  dark1: "dk1",
  dark2: "dk2",
  light1: "lt1",
  light2: "lt2",
  text1: "dk1",
  text2: "dk2",
  background1: "lt1",
  background2: "lt2",
  hyperlink: "hlink",
  followedHyperlink: "folHlink",
};
export function themeValues(value) {
  const result = { ...defaultTheme };
  for (const k of Object.keys(result)) {
    const v = value?.[k];
    if (
      typeof v === "string" &&
      (k in palette ? /^[a-f0-9]{6}$/i : /^[\w .-]{1,80}$/).test(v)
    )
      result[k] = v;
  }
  return result;
}
export function colorRef(n: Element, prefix: string) {
  const key = n?.getAttribute(
    prefix === "theme" ? "w:themeColor" : "w:themeFill",
  );
  if (!Object.hasOwn(palette, aliases[key] || key)) return "";
  return [
    key,
    n.getAttribute("w:" + prefix + "Tint"),
    n.getAttribute("w:" + prefix + "Shade"),
  ].join(":");
}
export function validRef(v: string) {
  if (typeof v !== "string") return false;
  const [key, tint, shade, ...rest] = v.split(":");
  return (
    !rest.length &&
    Object.hasOwn(palette, aliases[key] || key) &&
    [tint, shade].every((x) => /^(?:[a-f0-9]{2})?$/i.test(x))
  );
}
export function paint(v: string, theme) {
  if (/^[a-f0-9]{6}$/i.test(v)) return v;
  if (!validRef(v)) return "";
  const [k, t, s] = v.split(":");
  return transform(theme[aliases[k] || k], t, s);
}
export function design(t: HTMLTableElement) {
  try {
    const v = JSON.parse(t.dataset.gridDesign);
    if (!v?.fills || typeof v.fills !== "object") return;
    const fills = {};
    for (const k of groups)
      if (
        validRef(v.fills[k]) ||
        (typeof v.fills[k] === "string" && /^[a-f0-9]{6}$/i.test(v.fills[k]))
      )
        fills[k] = v.fills[k];
    return {
      ...v,
      fills,
      h: Math.max(1, Math.min(1000, Math.trunc(v.h) || 1)),
      v: Math.max(1, Math.min(1000, Math.trunc(v.v) || 1)),
    };
  } catch {
    return;
  }
}
export function repaint(t: HTMLTableElement, theme) {
  const d = design(t);
  if (!d) return;
  for (const row of Array.from(t.rows)) {
    const y = row.rowIndex,
      top = d.first && y === 0,
      bottom = d.last && y === t.rows.length - 1;
    let x = 0;
    for (const c of Array.from(row.cells)) {
      const left = d.left && x === 0,
        right = d.right && c === row.cells[row.cells.length - 1];
      const rules = ["wholeTable"];
      if (d.cols && !left && !right)
        rules.push(
          Math.floor((x - Number(!!d.left)) / d.v) % 2
            ? "band2Vert"
            : "band1Vert",
        );
      if (d.rows && !top && !bottom)
        rules.push(
          Math.floor((y - Number(!!d.first)) / d.h) % 2
            ? "band2Horz"
            : "band1Horz",
        );
      if (left) rules.push("firstCol");
      if (right) rules.push("lastCol");
      if (top) rules.push("firstRow");
      if (bottom) rules.push("lastRow");
      if ((left || right) && (top || bottom))
        rules.push((top ? "n" : "s") + (left ? "w" : "e") + "Cell");
      x += c.colSpan;
      if (c.dataset.fixedFill) continue;
      const key = rules.reverse().find((k) => d.fills[k]);
      const hex = paint(d.fills[key], theme);
      c.style.backgroundColor = hex ? "#" + hex : "";
    }
  }
}
export function ThemePanel({ el, data, update, notice, range }) {
  const [font, chooseFont] = useState("minor"),
    [accent, chooseAccent] = useState("accent1");
  function link() {
    const r = range.current as Range;
    if (!r || r.collapsed || !el.current.contains(r.commonAncestorContainer))
      return notice("Select text in Writer first.");
    const current = themeValues(data.wordTheme);
    const walker = document.createTreeWalker(el.current, NodeFilter.SHOW_TEXT);
    const pieces = [];
    while (walker.nextNode()) {
      const t = walker.currentNode as Text;
      if (
        !r.intersectsNode(t) ||
        t.parentElement.closest(
          "[contenteditable=false],sup,[data-ref],[data-caption],[data-merge]",
        )
      )
        continue;
      const from = t === r.startContainer ? r.startOffset : 0,
        to = t === r.endContainer ? r.endOffset : t.length;
      if (to > from) pieces.push({ t, from, to });
    }
    if (!pieces.length) return notice("Choose ordinary text.");
    for (const { t, from, to } of pieces.reverse()) {
      const span = document.createElement("span");
      if (to < t.length) t.splitText(to);
      const content = from ? t.splitText(from) : t;
      span.dataset.themeFace = font;
      span.dataset.themeInk = accent + "::";
      span.style.fontFamily = current[font];
      span.style.color = "#" + current[accent];
      content.replaceWith(span);
      span.append(content);
    }
    update({ ...data, wordTheme: current, html: el.current.innerHTML });
  }
  const [draft, set] = useState(null);
  const theme = draft || themeValues(data.wordTheme);
  function apply() {
    const clean = themeValues(theme);
    if (clean.major !== theme.major || clean.minor !== theme.minor)
      return notice("Use a Latin font name of up to 80 characters.");
    const root = el.current as HTMLElement;
    for (const n of root.querySelectorAll<HTMLElement>(
      "[data-theme-ink],[data-theme-face],[data-theme-fill]",
    )) {
      const ink = paint(n.dataset.themeInk, clean),
        fill = paint(n.dataset.themeFill, clean);
      if (ink) n.style.color = "#" + ink;
      if (fill) n.style.backgroundColor = "#" + fill;
      if (["major", "minor"].includes(n.dataset.themeFace))
        n.style.fontFamily = clean[n.dataset.themeFace];
    }
    for (const t of root.querySelectorAll("table")) repaint(t, clean);
    update({ ...data, wordTheme: clean, html: root.innerHTML });
    set(null);
  }
  return (
    <details>
      <summary>Document theme</summary>
      <small>
        Change linked Latin fonts, text colors and table fills. Use Table tools
        to apply a theme table.
      </small>
      {["major", "minor"].map((k) => (
        <label key={k}>
          {k === "major" ? "Heading font" : "Body font"}
          <input
            aria-label={"Theme " + k}
            value={theme[k]}
            onChange={(e) => set({ ...theme, [k]: e.target.value })}
          />
        </label>
      ))}
      {Object.keys(palette).map((k, i) => (
        <label key={k}>
          {
            [
              "Dark 1",
              "Light 1",
              "Dark 2",
              "Light 2",
              "Accent 1",
              "Accent 2",
              "Accent 3",
              "Accent 4",
              "Accent 5",
              "Accent 6",
              "Link",
              "Visited link",
            ][i]
          }
          <input
            type="color"
            aria-label={"Theme " + k}
            value={"#" + theme[k]}
            onChange={(e) =>
              set({ ...theme, [k]: e.target.value.slice(1).toUpperCase() })
            }
          />
        </label>
      ))}
      <button onClick={apply}>Apply theme</button>
      <button onClick={() => set(null)}>Discard edits</button>
      <label>
        Selection font
        <select value={font} onChange={(e) => chooseFont(e.target.value)}>
          <option value="major">Heading font</option>
          <option value="minor">Body font</option>
        </select>
      </label>
      <label>
        Selection accent
        <select value={accent} onChange={(e) => chooseAccent(e.target.value)}>
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <option key={i} value={"accent" + i}>
              Accent {i}
            </option>
          ))}
        </select>
      </label>
      <button disabled={!!draft} onClick={link}>
        Link selected text
      </button>
    </details>
  );
}
