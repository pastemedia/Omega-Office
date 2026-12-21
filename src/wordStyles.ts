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
export async function wordStyles(zip) {
  const raw = await zip.file("word/styles.xml")?.async("string");
  const root =
    raw && !/<!DOCTYPE/i.test(raw)
      ? new DOMParser().parseFromString(raw, "application/xml").documentElement
      : null;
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
  return (p: Element) => {
    const pp = child(p, "pPr"),
      levels = chain("paragraph", attr(child(pp, "pStyle"), "val"));
    return {
      paragraph: resolve("pPr", levels, pp),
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
