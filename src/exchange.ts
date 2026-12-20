import JSZip from "jszip";
import { parse, notes } from "./review";
const escapeXml = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const paragraphs = (s: string) =>
  s
    .split(/\r\n?|\n/)
    .map((t) => "<p>" + (escapeXml(t) || "<br>") + "</p>")
    .join("");
// Word 97–2003 main text stream, using the CLX piece table in the selected table stream.
async function binaryDoc(bytes: Uint8Array) {
  const CFB = await import("cfb");
  const file = CFB.read(bytes, { type: "array" });
  function stream(name) {
    const item = CFB.find(file, name);
    if (!item?.content) throw Error("Unsupported DOC stream");
    return new Uint8Array(item.content as any);
  }
  const word = stream("WordDocument"),
    fib = new DataView(word.buffer);
  if (fib.getUint16(0, true) !== 0xa5ec || fib.getUint16(2, true) < 193)
    throw Error("Choose a Word 97–2003 file");
  const flags = fib.getUint16(10, true);
  if (flags & 0x8100) throw Error("Encrypted DOC files cannot be opened");
  const table = stream(flags & 512 ? "1Table" : "0Table"),
    data = new DataView(table.buffer);
  let offset = fib.getUint32(418, true),
    left = fib.getUint32(76, true);
  while (table[offset] === 1) offset += 3 + data.getUint16(offset + 1, true);
  if (table[offset] !== 2) throw Error("Missing DOC piece table");
  const count = (data.getUint32(offset + 1, true) - 4) / 12;
  offset += 5;
  if (
    !Number.isInteger(count) ||
    count < 1 ||
    offset + count * 12 + 4 > table.length
  )
    throw Error("Invalid DOC piece table");
  let out = "";
  for (let i = 0; i < count && left > 0; i++) {
    const pos = offset + 4 * i;
    const len = Math.min(
      left,
      data.getUint32(pos + 4, true) - data.getUint32(pos, true),
    );
    const raw = data.getUint32(offset + 4 * (count + 1) + i * 8 + 2, true);
    const compressed = !!(raw & 0x40000000),
      start = (raw & 0x3fffffff) / (compressed ? 2 : 1);
    if (len < 0 || start + len * (compressed ? 1 : 2) > word.length)
      throw Error("Invalid DOC text length");
    out += new TextDecoder(compressed ? "windows-1252" : "utf-16le").decode(
      word.subarray(start, start + len * (compressed ? 1 : 2)),
    );
    left -= len;
  }
  if (left || !out) throw Error("Incomplete DOC text. Save a DOCX copy first.");
  return paragraphs(
    out
      .replace(/\x13[^\x14\x15]*\x14/g, "")
      .replace(/\x07/g, "\t")
      .replace(/[\x00-\x06\x0e-\x1f]/g, ""),
  );
}
function readRtf(text: string) {
  if (!text.startsWith("{\\rtf")) throw Error("Invalid RTF document");
  let state = { skip: false, uc: 1, b: false, i: false, ul: false },
    stack = [],
    fallback = 0,
    out = "",
    buf = "";
  function flush() {
    if (!buf) return;
    let s = escapeXml(buf);
    for (const k of ["b", "i", "ul"])
      if (state[k]) {
        const t = k === "ul" ? "u" : k;
        s = "<" + t + ">" + s + "</" + t + ">";
      }
    out += s;
    buf = "";
  }
  const tokens =
    /\\([a-z]+)(-?\d+)? ?|\\'([a-f\d]{2})|\\(.)|[{}]|[^{}\\\r\n]+/gi;
  for (let m; (m = tokens.exec(text));) {
    const [v, key, num, hex, symbol] = m;
    if (v === "{") {
      flush();
      stack.push(state);
      state = { ...state };
      continue;
    }
    if (v === "}") {
      flush();
      state = stack.pop() || state;
      continue;
    }
    if (
      symbol === "*" ||
      [
        "fonttbl",
        "colortbl",
        "stylesheet",
        "info",
        "pict",
        "object",
        "header",
        "footer",
        "fldinst",
        "listtable",
        "listoverridetable",
      ].includes(key)
    )
      state.skip = true;
    if (state.skip) continue;
    if (key) {
      flush();
      if (key === "uc") state.uc = Math.max(0, Math.min(16, +num));
      if (key === "u") {
        buf = String.fromCharCode(+num);
        fallback = state.uc;
      }
      if (key === "par") out += "</p><p>";
      if (key === "line") out += "<br>";
      if (key === "tab") out += "&#9;";
      if (key === "ulnone") state.ul = false;
      if (key === "plain") state.b = state.i = state.ul = false;
      if (["b", "i", "ul"].includes(key)) state[key] = num !== "0";
      continue;
    }
    const chars = hex
      ? new TextDecoder("windows-1252").decode(Uint8Array.of(parseInt(hex, 16)))
      : symbol || v;
    buf += chars.slice(fallback);
    fallback = Math.max(0, fallback - chars.length);
  }
  flush();
  return "<p>" + out + "</p>";
}
export async function importText(file, ext) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (ext === "doc" && bytes[0] === 208) return binaryDoc(bytes);
  if (ext !== "odt")
    return readRtf(new TextDecoder("windows-1252").decode(bytes));
  const z = await JSZip.loadAsync(bytes);
  const x = new DOMParser().parseFromString(
    await z.file("content.xml").async("string"),
    "text/xml",
  );
  function convert(n) {
    if (n.nodeType === 3) return escapeXml(n.textContent);
    const k = n.localName;
    if (k === "s")
      return "&nbsp;".repeat(
        Math.min(100, Math.max(1, +n.getAttribute("text:c") || 1)),
      );
    if (k === "tab") return "&#9;";
    if (k === "line-break") return "<br>";
    const tag =
      k === "h"
        ? "h" +
          Math.min(6, Math.max(1, +n.getAttribute("text:outline-level") || 1))
        : {
            p: "p",
            list: "ul",
            "list-item": "li",
            table: "table",
            "table-row": "tr",
            "table-cell": "td",
          }[k];
    const s = [...n.childNodes].map(convert).join("");
    return tag ? "<" + tag + ">" + s + "</" + tag + ">" : s;
  }
  const body = x.getElementsByTagNameNS("*", "text")[0];
  if (!body) throw Error("No ODT text");
  return convert(body);
}
const odt = "application/vnd.oasis.opendocument.text";
export async function exportText(data, name, ext) {
  const root = parse(data.html);
  root.append(notes(root));
  const blocks = new Set(
    root.querySelectorAll("p,li,h1,h2,h3,h4,h5,h6,div,blockquote,pre,td,th"),
  );
  const lines = [];
  function visit(n, tag = "P") {
    if (n.nodeType === 3) {
      if (n.data) lines.push({ tag, text: n.data });
      return;
    }
    if (n.tagName === "BR") {
      lines.push({ tag, text: "" });
      return;
    }
    if (
      blocks.has(n) &&
      !n.querySelector("p,li,h1,h2,h3,h4,h5,h6,div,blockquote,pre,td,th")
    ) {
      lines.push({
        tag: n.tagName,
        text: n.innerText || n.textContent,
        html: n,
      });
      return;
    }
    for (const child of n.childNodes) visit(child, n.tagName);
  }
  if (ext === "rtf") {
    function rtf(n) {
      if (n.nodeType === 3)
        return n.data.replace(/[{}\\]|[^ -~]/g, (c) =>
          c.charCodeAt(0) > 126 || c.charCodeAt(0) < 32
            ? "\\u" + ((c.charCodeAt(0) << 16) >> 16) + "?"
            : "\\" + c,
        );
      if (n.tagName === "BR") return "\\line ";
      if (n.dataset?.break) return "\\page ";
      const control = {
        B: "b",
        STRONG: "b",
        I: "i",
        EM: "i",
        U: "ul",
        H1: "b\\fs40",
        H2: "b\\fs32",
      }[n.tagName];
      const text = [...n.childNodes].map(rtf).join("");
      return (
        (control ? "{\\" + control + " " + text + "}" : text) +
        (blocks.has(n) ? "\\par\n" : "")
      );
    }
    return new Blob(["{\\rtf1\\ansi\\uc1 " + rtf(root) + "}"]);
  }
  const z = new JSZip();
  z.file("mimetype", ext === "odt" ? odt : "application/epub+zip", {
    compression: "STORE",
  });
  if (ext === "odt") {
    visit(root);
    const ns = "urn:oasis:names:tc:opendocument:xmlns:";
    z.file(
      "styles.xml",
      '<office:document-styles xmlns:office="' +
        ns +
        'office:1.0" office:version="1.2"><office:styles/></office:document-styles>',
    );
    z.file(
      "META-INF/manifest.xml",
      '<manifest:manifest xmlns:manifest="' +
        ns +
        'manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:media-type="' +
        odt +
        '"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/><manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/></manifest:manifest>',
    );
    const content = lines
      .map((l) =>
        /^H\d$/.test(l.tag)
          ? '<text:h text:outline-level="' +
            l.tag[1] +
            '">' +
            escapeXml(l.text) +
            "</text:h>"
          : "<text:p>" + escapeXml(l.text) + "</text:p>",
      )
      .join("");
    z.file(
      "content.xml",
      '<office:document-content xmlns:office="' +
        ns +
        'office:1.0" xmlns:text="' +
        ns +
        'text:1.0" office:version="1.2"><office:body><office:text>' +
        content +
        "</office:text></office:body></office:document-content>",
    );
  } else {
    const title = escapeXml(name),
      lang = escapeXml(data.lang || "en"),
      uid = crypto.randomUUID();
    let manifest = "",
      number = 0;
    for (const img of Array.from(root.querySelectorAll("img"))) {
      const m = /^data:image\/(png|jpeg);base64,(.+)$/.exec(img.src);
      if (!m) {
        img.remove();
        continue;
      }
      const id = "pic" + ++number,
        src = id + "." + m[1];
      z.file(src, m[2], { base64: true });
      img.setAttribute("src", src);
      img.alt = img.alt || "";
      manifest +=
        '<item id="' +
        id +
        '" href="' +
        src +
        '" media-type="image/' +
        m[1] +
        '"/>';
    }
    root
      .querySelectorAll("font")
      .forEach((f) => f.replaceWith(...Array.from(f.childNodes)));
    root.querySelectorAll("a").forEach((a) => {
      if (!/^(https?:|mailto:)/.test(a.href)) a.removeAttribute("href");
    });
    const links = Array.from(root.querySelectorAll("h1,h2,h3"))
      .map((h, i) => {
        h.id = "chapter" + i;
        return (
          '<li><a href="book.xhtml#' +
          h.id +
          '">' +
          escapeXml(h.textContent) +
          "</a></li>"
        );
      })
      .join("");
    z.file(
      "META-INF/container.xml",
      '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    );
    const page = (body) =>
      '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="' +
      lang +
      '"><head><title>' +
      title +
      "</title><style>img{max-width:100%}h1{break-before:page}table{border-collapse:collapse}td{border:1px solid;padding:.3em}</style></head><body>" +
      body +
      "</body></html>";
    z.file("book.xhtml", page(new XMLSerializer().serializeToString(root)));
    z.file(
      "nav.xhtml",
      page(
        '<nav epub:type="toc"><h1>' +
          title +
          "</h1><ol>" +
          (links || '<li><a href="book.xhtml">' + title + "</a></li>") +
          "</ol></nav>",
      ),
    );
    z.file(
      "book.opf",
      '<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="id" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">urn:uuid:' +
        uid +
        "</dc:identifier><dc:title>" +
        title +
        "</dc:title><dc:language>" +
        lang +
        '</dc:language><meta property="dcterms:modified">' +
        new Date().toISOString().slice(0, 19) +
        'Z</meta></metadata><manifest><item id="nav" properties="nav" href="nav.xhtml" media-type="application/xhtml+xml"/><item id="book" href="book.xhtml" media-type="application/xhtml+xml"/>' +
        manifest +
        '</manifest><spine><itemref idref="book"/></spine></package>',
    );
  }
  return z.generateAsync({ type: "blob", compression: "DEFLATE" });
}
