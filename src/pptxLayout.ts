// Resolve only local relationships in the presentation package. Shared
// layouts, masters and themes are parsed once per import.
type Part = { doc: Document; path: string };
const child = (e: Element, tag: string) =>
  e && Array.from(e.children).find((n) => n.localName === tag);
const first = (e: Element | Document, tag: string) =>
  e?.getElementsByTagNameNS("*", tag)[0];
function target(path: string, relative: string) {
  if (!relative || /[:\\?#]/.test(relative)) return;
  const parts = relative.startsWith("/") ? [] : path.split("/").slice(0, -1);
  for (const segment of relative.split("/")) {
    if (!segment || segment === ".") continue;
    if (segment === "..") {
      if (!parts.pop()) return;
    } else parts.push(segment);
  }
  if (parts[0] === "ppt") return parts.join("/");
}
function role(ph: Element) {
  const type = ph?.getAttribute("type") || "obj";
  if (type === "ctrTitle") return "title";
  if (
    [
      "subTitle",
      "obj",
      "pic",
      "chart",
      "tbl",
      "media",
      "dgm",
      "clipArt",
    ].includes(type)
  )
    return "body";
  return type;
}
function placeholders(part: Part) {
  const byIndex = new Map<string, Element>(),
    byRole = new Map<string, Element>();
  for (const sp of Array.from(
    part?.doc.getElementsByTagNameNS("*", "sp") ?? [],
  )) {
    const ph = first(sp, "ph");
    if (!ph) continue;
    const index = ph.getAttribute("idx") || "0";
    if (!byIndex.has(index)) byIndex.set(index, sp);
    if (!byRole.has(role(ph))) byRole.set(role(ph), sp);
  }
  return { byIndex, byRole };
}
export function layoutReader(xml: (path: string) => Promise<Document>) {
  const cache = new Map<string, Promise<Document>>();
  function load(path: string) {
    if (!cache.has(path)) cache.set(path, xml(path));
    return cache.get(path);
  }
  async function linked(path: string, type: string): Promise<Part | undefined> {
    if (!path) return;
    const rels = await load(path.replace(/([^/]+)$/, "_rels/$1.rels"));
    const rel = Array.from(
      rels.getElementsByTagNameNS("*", "Relationship"),
    ).find(
      (e) =>
        e.getAttribute("Type")?.endsWith("/" + type) &&
        e.getAttribute("TargetMode") !== "External",
    );
    const dest = target(path, rel?.getAttribute("Target"));
    if (dest) return { path: dest, doc: await load(dest) };
  }
  return async (path: string, doc: Document) => {
    const layout = await linked(path, "slideLayout");
    const master = await linked(layout?.path, "slideMaster");
    const theme = await linked(master?.path, "theme");
    const local = placeholders(layout),
      base = placeholders(master);
    const scheme = first(theme?.doc, "clrScheme");
    const mapping =
      first(doc, "overrideClrMapping") ??
      first(layout?.doc, "overrideClrMapping") ??
      first(master?.doc, "clrMap");
    function color(fill: Element) {
      const schemeName = child(fill, "schemeClr")?.getAttribute("val");
      const aliases = { tx1: "dk1", tx2: "dk2", bg1: "lt1", bg2: "lt2" };
      const name =
        schemeName &&
        (mapping?.getAttribute(schemeName) ||
          aliases[schemeName] ||
          schemeName);
      const source = name ? child(scheme, name) : fill;
      const value =
        child(source, "srgbClr")?.getAttribute("val") ||
        child(source, "sysClr")?.getAttribute("lastClr");
      if (/^[0-9a-f]{6}$/i.test(value || "")) return "#" + value;
    }
    // Master objects sit behind layout objects. Placeholder samples and
    // hidden shapes are not actual slide content. Only include top-level
    // shapes because group coordinates require a separate transform.
    const showsMaster = (owner: Document) =>
      !["0", "false", "off"].includes(
        owner?.documentElement.getAttribute("showMasterSp"),
      );
    const artwork: { shape: Element; owner: string }[] = [];
    if (showsMaster(doc)) {
      for (const part of [showsMaster(layout?.doc) ? master : null, layout]) {
        if (!part) continue;
        const tree = first(part.doc, "spTree");
        for (const shape of Array.from(tree?.children ?? [])) {
          if (!["sp", "pic"].includes(shape.localName) || first(shape, "ph"))
            continue;
          if (
            ["1", "true"].includes(
              first(shape, "cNvPr")?.getAttribute("hidden"),
            )
          )
            continue;
          if (first(shape, "videoFile") || first(shape, "audioFile")) continue;
          artwork.push({ shape, owner: part.path });
        }
      }
    }
    const background = [{ path, doc }, layout, master].find((p) =>
      first(p?.doc, "bg"),
    );
    const bg = first(background?.doc, "bg");
    return {
      artwork,
      bg,
      backgroundPath: background?.path,
      backgroundColor: color(first(bg, "solidFill") ?? first(bg, "bgRef")),
      shape(sp: Element) {
        const ph = first(sp, "ph");
        const parent = ph && local.byIndex.get(ph.getAttribute("idx") || "0");
        const kind = role(first(parent, "ph") ?? ph);
        const root = ph && base.byRole.get(kind);
        const chain = [sp, parent, root].filter(Boolean);
        const transforms = chain.map((n) => child(child(n, "spPr"), "xfrm"));
        const p = first(sp, "p"),
          pPr = child(p, "pPr");
        const level =
          "lvl" + (1 + Number(pPr?.getAttribute("lvl") || 0)) + "pPr";
        const paras = [
          pPr,
          ...chain.map((n) => child(first(n, "lstStyle"), level)),
        ];
        if (ph) {
          const style =
            kind === "title"
              ? "titleStyle"
              : kind === "body"
                ? "bodyStyle"
                : "otherStyle";
          paras.push(child(first(master?.doc, style), level));
        }
        const runs = [
          first(p, "rPr"),
          ...paras.map((n) => child(n, "defRPr")),
        ].filter(Boolean);
        const attr = (key: string) =>
          runs.find((n) => n.hasAttribute(key))?.getAttribute(key);
        let font = runs
          .map((n) => child(n, "latin")?.getAttribute("typeface"))
          .find(Boolean);
        if (font === "+mj-lt" || font === "+mn-lt")
          font = child(
            first(theme?.doc, font === "+mj-lt" ? "majorFont" : "minorFont"),
            "latin",
          )?.getAttribute("typeface");
        const textColor =
          runs.map((n) => color(child(n, "solidFill"))).find(Boolean) ??
          color(first(sp, "fontRef"));
        return {
          pos: transforms.map((n) => child(n, "off")).find(Boolean),
          size: transforms.map((n) => child(n, "ext")).find(Boolean),
          align: paras
            .find((n) => n?.hasAttribute("algn"))
            ?.getAttribute("algn"),
          font,
          attr,
          textColor,
          fill: color(child(child(sp, "spPr"), "solidFill")),
        };
      },
    };
  };
}
