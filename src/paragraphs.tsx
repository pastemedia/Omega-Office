import React, { useState } from "react";
const fields = [
  ["marginLeft", "Left indent", 0, 360],
  ["marginRight", "Right indent", 0, 360],
  ["textIndent", "First line", -360, 360],
  ["marginTop", "Space before", 0, 200],
  ["marginBottom", "Space after", 0, 200],
] as const;
const selector = "p,h1,h2,h3,h4,h5,h6,li,div,blockquote,pre";
export function paragraphTargets(el, range): HTMLElement[] {
  const r = range.current;
  if (!r || !el.current.contains(r.commonAncestorContainer)) return [];
  if (r.collapsed) {
    const n = r.startContainer;
    const p = (n.nodeType === 1 ? n : n.parentElement)?.closest(selector);
    return p && p !== el.current ? [p] : [];
  }
  return Array.from<HTMLElement>(el.current.querySelectorAll(selector)).filter(
    (p) => r.intersectsNode(p) && !p.querySelector(selector),
  );
}
function points(v: string) {
  const x = parseFloat(v) || 0;
  return +(v.endsWith("pt") ? x : x * 0.75).toFixed(2);
}
export function Paragraphs({ el, range, sync, notice, data }) {
  const [settings, set] = useState<any>({});
  const targets = () => paragraphTargets(el, range);
  function read() {
    const p = targets()[0];
    if (!p) return notice("Select a paragraph first");
    const style = p.style;
    const line = style.lineHeight;
    set({
      ...Object.fromEntries(fields.map(([k]) => [k, points(style[k])])),
      textAlign: style.textAlign || "left",
      line:
        line.endsWith("px") || line.endsWith("pt")
          ? points(line)
          : parseFloat(line) || data.spacing || 1.55,
      rule:
        p.dataset.lineRule === "atLeast"
          ? "atLeast"
          : /px$|pt$/.test(line)
            ? "exact"
            : "multiple",
    });
  }
  function apply(clear = false) {
    const list = targets();
    if (!list.length) return notice("Select paragraphs in the document first");
    const patch: any = {};
    for (const [k, label, min, max] of fields) {
      const v = settings[k];
      if (clear) patch[k] = "";
      else if (v !== "" && v != null) {
        if (!Number.isFinite(+v) || v < min || v > max)
          return notice(
            label + " must be between " + min + " and " + max + " pt",
          );
        patch[k] = v + "pt";
      }
    }
    if (clear || settings.textAlign)
      patch.textAlign = clear ? "" : settings.textAlign;
    if (clear) patch.lineHeight = "";
    else if (settings.line != null && settings.line !== "") {
      const exact = settings.rule === "exact" || settings.rule === "atLeast";
      if (!(
        settings.line >= (exact ? 4 : 0.5) &&
        settings.line <= (exact ? 200 : 10)
      ))
        return notice(
          exact ? "Enter 4–200 points" : "Enter a multiple from 0.5 to 10",
        );
      patch.lineHeight = settings.line + (exact ? "pt" : "");
    }
    if (!Object.keys(patch).length) return notice("Choose a setting first");
    for (const p of list) {
      Object.assign(p.style, patch);
      if ("lineHeight" in patch) {
        if (!clear && settings.rule === "atLeast")
          p.dataset.lineRule = "atLeast";
        else delete p.dataset.lineRule;
      }
    }
    sync();
    if (clear) set({});
    notice(
      "Updated " + list.length + " paragraph" + (list.length === 1 ? "" : "s"),
    );
  }
  return (
    <>
      <h3>Paragraph formatting</h3>
      <small>
        Select one or more paragraphs. Blank fields preserve current settings.
        Measurements are in points.
      </small>
      <button onClick={read}>Copy paragraph settings</button>
      <label>
        Alignment
        <select
          aria-label="Paragraph alignment"
          value={settings.textAlign || ""}
          onChange={(e) => set({ ...settings, textAlign: e.target.value })}
        >
          <option value="">Unchanged</option>
          {["Left", "Center", "Right", "Justify"].map((t) => (
            <option key={t} value={t.toLowerCase()}>
              {t}
            </option>
          ))}
        </select>
      </label>
      {fields.map(([k, label, min, max]) => (
        <label key={k}>
          {label}
          <input
            type="number"
            step="any"
            min={min}
            max={max}
            aria-label={label + " (pt)"}
            value={settings[k] ?? ""}
            onChange={(e) => set({ ...settings, [k]: e.target.value })}
          />
        </label>
      ))}
      <small>Use a negative first line for a hanging indent.</small>
      <label>
        Line spacing
        <select
          aria-label="Spacing rule"
          value={settings.rule || "multiple"}
          onChange={(e) => set({ ...settings, rule: e.target.value, line: "" })}
        >
          <option value="multiple">Multiple</option>
          <option value="exact">Exactly (pt)</option>
          <option value="atLeast">At least (pt)</option>
        </select>
      </label>
      <label>
        At
        <input
          aria-label="Paragraph line spacing"
          type="number"
          step="any"
          value={settings.line ?? ""}
          onChange={(e) => set({ ...settings, line: e.target.value })}
        />
      </label>
      <button className="primary" onClick={() => apply()}>
        Apply to selection
      </button>
      <button onClick={() => apply(true)}>Reset paragraph layout</button>
    </>
  );
}
