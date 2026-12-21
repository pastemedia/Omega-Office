import JSZip from "jszip";
const ns = "http://schemas.openxmlformats.org/officeDocument/2006/bibliography";
const rel =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships/";
const ds = "http://schemas.openxmlformats.org/officeDocument/2006/customXml";
export const sourceTag = /^[A-Za-z0-9_-]{1,80}$/;
const xml = (text: string) =>
  new DOMParser().parseFromString(text, "application/xml");
const serialize = (node: Node) => new XMLSerializer().serializeToString(node);
export async function loadSources(zip, layout) {
  const sources = [],
    tags = new Set();
  for (const path of Object.keys(zip.files)
    .filter((p) => /^customXml\/item\d+\.xml$/i.test(p))
    .slice(0, 64)) {
    const root = xml(await zip.file(path).async("string")).documentElement;
    if (root.namespaceURI !== ns || root.localName !== "Sources") continue;
    const style =
      root.getAttribute("StyleName") ||
      root.getAttribute("SelectedStyle") ||
      "";
    layout.citationStyle = /mla/i.test(style)
      ? "MLA"
      : /chicago/i.test(style)
        ? "Chicago"
        : "APA";
    for (const item of Array.from(root.getElementsByTagNameNS(ns, "Source"))) {
      const read = (k) =>
        item.getElementsByTagNameNS(ns, k)[0]?.textContent?.trim() || "";
      const tag = read("Tag");
      if (
        sources.length >= 500 ||
        !sourceTag.test(tag) ||
        tags.has(tag) ||
        read("SourceType") !== "Book"
      )
        continue;
      const author =
        read("Corporate") ||
        [read("Last"), read("First")].filter(Boolean).join(", ");
      sources.push({
        tag,
        author,
        title: read("Title"),
        publisher: read("Publisher"),
        year: read("Year"),
      });
      tags.add(tag);
    }
  }
  if (sources.length) layout.sources = sources;
}
export async function saveSources(blob, data) {
  if (!data.sources?.length) return blob;
  const z = await JSZip.loadAsync(blob),
    style = data.citationStyle || "APA";
  const doc = xml('<b:Sources xmlns:b="' + ns + '"/>'),
    root = doc.documentElement;
  root.setAttribute("StyleName", style);
  root.setAttribute("SelectedStyle", "/" + style + ".XSL");
  function field(parent, key, value?) {
    const n = doc.createElementNS(ns, "b:" + key);
    parent.append(n);
    if (value != null) n.textContent = value;
    return n;
  }
  for (const [i, s] of data.sources.entries()) {
    const node = field(root, "Source");
    field(node, "Tag", s.tag || "Book" + i);
    field(node, "SourceType", "Book");
    field(field(field(node, "Author"), "Author"), "Corporate", s.author);
    for (const k of ["Year", "Title", "Publisher"])
      field(node, k, s[k.toLowerCase()]);
  }
  z.file("customXml/item1.xml", serialize(doc));
  z.file(
    "customXml/itemProps1.xml",
    '<ds:datastoreItem ds:itemID="{' +
      crypto.randomUUID().toUpperCase() +
      '}" xmlns:ds="' +
      ds +
      '"><ds:schemaRefs><ds:schemaRef ds:uri="' +
      ns +
      '"/></ds:schemaRefs></ds:datastoreItem>',
  );
  const relations =
    "http://schemas.openxmlformats.org/package/2006/relationships";
  z.file(
    "customXml/_rels/item1.xml.rels",
    '<Relationships xmlns="' +
      relations +
      '"><Relationship Id="rId1" Type="' +
      rel +
      'customXmlProps" Target="itemProps1.xml"/></Relationships>',
  );
  for (const [path, name, attrs] of [
    [
      "word/_rels/document.xml.rels",
      "Relationship",
      {
        Id: "rIdWriterSources",
        Type: rel + "customXml",
        Target: "../customXml/item1.xml",
      },
    ],
    [
      "[Content_Types].xml",
      "Override",
      {
        PartName: "/customXml/itemProps1.xml",
        ContentType:
          "application/vnd.openxmlformats-officedocument.customXmlProperties+xml",
      },
    ],
  ] as const) {
    const file = xml(await z.file(path).async("string")),
      node = file.createElementNS(file.documentElement.namespaceURI, name);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    file.documentElement.append(node);
    z.file(path, serialize(file));
  }
  return z.generateAsync({ type: "blob", compression: "DEFLATE" });
}
