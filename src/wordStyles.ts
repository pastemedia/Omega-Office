// Resolve just the properties Writer renders. Keep the source package untouched
// so Mammoth still sees the original style names and list definitions.
const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const attr = (n: Element, key: string) => n?.getAttributeNS(W, key);
const child = (n: Element, key: string) =>
  n &&
  Array.from(n.children).find(
    (c) => c.namespaceURI === W && c.localName === key,
  );
const enabled = (n: Element) =>
  !["false", "0", "off"].includes(attr(n, "val")?.toLowerCase());
const paragraph = [
  "ind",
  "spacing",
  "jc",
  "keepNext",
  "keepLines",
  "pageBreakBefore",
  "widowControl",
];
const run = ["rFonts", "sz", "color", "shd", "smallCaps", "b", "i"];
export async function wordStyles(root: Element, layout, paragraphCss, runCss) {
  const defaults = child(root, "docDefaults");
  const styles = new Map<string, Element>(),
    fallback = new Map<string, string>();
  for (const s of Array.from(root?.children ?? []) as Element[]) {
    if (s.localName !== "style") continue;
    const id = attr(s, "styleId");
    if (!id) continue;
    styles.set(id, s);
    if (["true", "1", "on"].includes(attr(s, "default")))
      fallback.set(attr(s, "type"), id);
  }
  function chain(type: string, id: string) {
    const seen = new Set<string>(),
      levels: Element[] = [];
    let key = id || fallback.get(type);
    while (key && !seen.has(key) && levels.length < 64) {
      const s = styles.get(key);
      if (!s || attr(s, "type") !== type) break;
      seen.add(key);
      levels.unshift(s);
      key = attr(child(s, "basedOn"), "val");
    }
    return levels;
  }
  function resolve(kind: string, levels: Element[], direct: Element) {
    const props = document.createElementNS(W, "w:" + kind);
    const values = new Map<string, Element>();
    const base = child(child(defaults, kind + "Default"), kind);
    for (const layer of [base, ...levels.map((s) => child(s, kind)), direct]) {
      if (!layer) continue;
      for (const item of Array.from(layer.children)) {
        const key = item.localName;
        if (
          item.namespaceURI !== W ||
          !(kind === "pPr" ? paragraph : run).includes(key)
        )
          continue;
        let v = values.get(key);
        if (!v) {
          v = document.createElementNS(W, "w:" + key);
          values.set(key, v);
          props.append(v);
        }
        // Word's style-level bold, italic and small caps toggle the parent.
        if (
          ["b", "i", "smallCaps"].includes(key) &&
          layer !== direct &&
          layer !== base
        ) {
          if (enabled(item))
            v.setAttributeNS(W, "w:val", attr(v, "val") === "1" ? "0" : "1");
          else if (!v.hasAttributes()) v.setAttributeNS(W, "w:val", "0");
          continue;
        }
        if (!["spacing", "ind", "rFonts"].includes(key))
          for (const a of Array.from(v.attributes)) v.removeAttributeNode(a);
        // A more specific literal font supersedes the inherited theme link.
        if (
          key === "rFonts" &&
          attr(item, "ascii") != null &&
          attr(item, "asciiTheme") == null &&
          attr(item, "hAnsiTheme") == null
        ) {
          v.removeAttributeNS(W, "asciiTheme");
          v.removeAttributeNS(W, "hAnsiTheme");
        }
        if (key === "ind") {
          if (attr(item, "firstLine") != null)
            v.removeAttributeNS(W, "hanging");
          if (attr(item, "hanging") != null)
            v.removeAttributeNS(W, "firstLine");
        }
        for (const a of Array.from(item.attributes))
          if (a.namespaceURI === W)
            v.setAttributeNS(W, "w:" + a.localName, a.value);
        if (["b", "i", "smallCaps"].includes(key))
          v.setAttributeNS(W, "w:val", enabled(item) ? "1" : "0");
      }
    }
    return props;
  }

  // Assign stable internal IDs in document order so the two review snapshots
  // and the original-layout comparison agree even after separate imports.
  const ids = new Map<Element, string>();
  let serial = 0;
  for (const [id, style] of styles) {
    serial++;
    let generated = "Omega" + serial.toString(16).padStart(32, "0");
    while (styles.has(generated))
      generated = "Omega" + (++serial).toString(16).padStart(32, "0");
    ids.set(style, /^Omega[a-f0-9]{32}$/.test(id) ? id : generated);
  }
  const linked = new Map<string, any>();
  layout.namedStyles = [];
  function link(kind: string, key: string) {
    if (!key || (kind === "paragraph" && /^heading[1-9]$/i.test(key))) return;
    const path = chain(kind, key);
    let parent = "";
    for (const s of path) {
      const id = ids.get(s);
      if (!linked.has(id)) {
        const name = attr(child(s, "name"), "val") || attr(s, "styleId");
        const props = kind === "paragraph" ? paragraphCss(child(s, "pPr")) : {};
        const values = { ...props, ...runCss(child(s, "rPr")) };
        for (const k of Object.keys(values)) {
          if (k.startsWith("break") && values[k] === "") values[k] = "auto";
          if (!values[k] || k === "--word-line-rule") delete values[k];
        }
        const entry = { id, name, kind, parent, values };
        linked.set(id, entry);
        layout.namedStyles.push(entry);
      }
      parent = id;
    }
    return parent;
  }
  return (p: Element) => {
    const pp = child(p, "pPr"),
      levels = chain("paragraph", attr(child(pp, "pStyle"), "val"));
    return {
      paragraph: resolve("pPr", levels, pp),
      paragraphId: link("paragraph", attr(child(pp, "pStyle"), "val")),
      direct: paragraphCss(pp),
      runId(r: Element) {
        return link("character", attr(child(child(r, "rPr"), "rStyle"), "val"));
      },

      run(r: Element) {
        const rp = child(r, "rPr");
        return resolve(
          "rPr",
          [...levels, ...chain("character", attr(child(rp, "rStyle"), "val"))],
          rp,
        );
      },
    };
  };
}
