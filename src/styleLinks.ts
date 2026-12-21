export const runProps = [
  "fontFamily",
  "fontWeight",
  "fontStyle",
  "fontSize",
  "color",
  "fontVariant",
  "backgroundColor",
];
export const props = [
  ...runProps,
  "textAlign",
  "marginTop",
  "marginBottom",
  "marginLeft",
  "marginRight",
  "lineHeight",
  "textIndent",
  "breakBefore",
  "breakInside",
  "breakAfter",
  "widows",
  "orphans",
];
export function resolved(list, id) {
  const seen = new Set(),
    chain = [];
  while (id) {
    if (seen.has(id)) throw Error("Styles cannot inherit from themselves.");
    seen.add(id);
    const found = list.find((d) => d.id === id);
    if (!found) break;
    chain.unshift(found.values);
    id = found.parent;
  }
  return Object.assign({}, ...chain);
}
function canonical(key, value) {
  const style = document.createElement("span").style;
  style[key] = value || "";
  return style[key];
}
// Imported spans include computed properties for accurate on-screen rendering.
// Reconcile only properties still controlled by the style, preserving overrides.
export function refreshLinks(root: HTMLElement, list, next?) {
  const before = new Map(),
    after = new Map();
  function read(cache, items, id) {
    if (!cache.has(id)) cache.set(id, resolved(items, id));
    return cache.get(id);
  }
  for (const n of root.querySelectorAll<HTMLElement>(
    "[data-named-style], [data-named-style] span",
  )) {
    const inline = n.tagName === "SPAN";
    const para = inline
      ? n.parentElement.closest<HTMLElement>("[data-named-style]:not(span)")
          ?.dataset.namedStyle
      : undefined;
    const own = n.dataset.namedStyle;
    const overrides = new Set((n.dataset.styleOverrides || "").split(" "));
    const old = { ...read(before, list, para), ...read(before, list, own) };
    const current = next
      ? { ...read(after, next, para), ...read(after, next, own) }
      : {};
    for (const k of inline ? runProps : props) {
      if (overrides.has(k) || (!(k in old) && !(k in current))) continue;
      if (n.style[k] && n.style[k] !== canonical(k, old[k])) continue;
      if (next && old[k] === current[k]) continue;
      n.style[k] = current[k] || "";
    }
  }
}
