import React, { useState } from "react";
import JSZip from "jszip";
import { download } from "./model";
import { diffChars } from "diff";
const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const all = (el: Element | Document, key: string) =>
  Array.from(el.getElementsByTagNameNS(W, key));
const word = (el: Element, ...names: string[]) =>
  el?.namespaceURI === W && names.includes(el.localName);
const simple = (el: Element, tag: string) =>
  Array.from(el.children).every(
    (r) =>
      word(r, "pPr") ||
      (word(r, "r") &&
        Array.from(r.children).every((t) => word(t, "rPr", tag))),
  );
async function read(file: File) {
  if (!/\.docx$/i.test(file.name) || file.size > 64000000)
    throw Error("Select a DOCX under 64 MB.");
  const zip = await JSZip.loadAsync(file);
  const paths = Object.keys(zip.files);
  if (
    paths.length > 5000 ||
    paths.reduce(
      (n, k) => n + ((zip.files[k] as any)._data?.uncompressedSize || 0),
      0,
    ) > 160000000
  )
    throw Error("Document too large.");
  if (paths.some((k) => /^_xmlsignatures|vbaProject\.bin$/i.test(k)))
    throw Error("Signed or macro-enabled file. Keep the original.");
  async function part(path: string) {
    const raw = await zip.file(path)?.async("string");
    if (!raw || /<!DOCTYPE/i.test(raw)) throw Error("Unsupported Word XML");
    const xml = new DOMParser().parseFromString(raw, "application/xml");
    if (xml.querySelector("parsererror")) throw Error("Unreadable Word XML");
    return xml;
  }
  if (
    zip.file("word/settings.xml") &&
    all(await part("word/settings.xml"), "documentProtection").some(
      (p) =>
        !["0", "false", "off"].includes(p.getAttributeNS(W, "enforcement")),
    )
  )
    throw Error("This document is protected.");
  const xml = await part("word/document.xml");
  if (!word(xml.documentElement, "document"))
    throw Error("Unsupported Word dialect.");
  return { xml, zip, part };
}
async function save({ xml, zip }, name: string) {
  zip.file("word/document.xml", new XMLSerializer().serializeToString(xml));
  await download(
    name,
    await zip.generateAsync({ type: "blob", compression: "DEFLATE" }),
  );
}
const storyParent = (n: Element) =>
  word(n, "body", "tc", "hdr", "ftr", "footnote", "endnote");
const changeKinds = ["ins", "del", "rPrChange", "pPrChange"];
function revisions(xml: Document, path: string) {
  return all(xml, "*")
    .filter((el) => word(el, ...changeKinds))
    .map((el) => {
      const inserted = word(el, "ins"),
        format = word(el, "rPrChange", "pPrChange");
      const parent = el.parentElement,
        container = parent?.parentElement;
      const attr = (key) => el.getAttributeNS(W, key);
      const previous = el.firstElementChild;
      const run = word(el, "rPrChange");
      const paragraph = run ? container?.parentElement : container;
      const tag = inserted ? "t" : "delText";
      const scope = format ? container : el;
      const text = scope
        ? all(scope, format ? "t" : tag)
            .map((t) => t.textContent)
            .join("")
        : "";
      const supported = format
        ? !!previous &&
          word(previous, run ? "rPr" : "pPr") &&
          word(parent, previous.localName) &&
          word(container, run ? "r" : "p") &&
          word(paragraph, "p") &&
          storyParent(paragraph.parentElement) &&
          !all(parent, "sectPr").length &&
          all(parent, "*").filter((n) => word(n, ...changeKinds)).length === 1
        : !!text &&
          word(parent, "p") &&
          storyParent(container) &&
          simple(el, tag) &&
          !all(el, "rPrChange").length;
      const describe = (n: Element) =>
        Array.from(n.children)
          .filter((x) => x !== el)
          .map(
            (x) =>
              x.localName +
              (x.hasAttributeNS(W, "val")
                ? " " + x.getAttributeNS(W, "val")
                : ""),
          )
          .join(", ") || "default";
      return {
        el,
        path,
        format,
        inserted,
        supported,
        text,
        author: attr("author"),
        date: attr("date"),
        id: attr("id"),
        kind: format
          ? run
            ? "Character formatting"
            : "Paragraph formatting"
          : inserted
            ? "Insertion"
            : "Deletion",
        detail:
          format && supported
            ? describe(previous) + " → " + describe(parent)
            : "",
      };
    });
}
async function inspect(file: File) {
  const pkg = await read(file);
  const items = revisions(pkg.xml, "word/document.xml");
  for (const path of Object.keys(pkg.zip.files)
    .filter((k) =>
      /^word\/(?:header\d*|footer\d*|footnotes|endnotes)\.xml$/.test(k),
    )
    .sort()) {
    const xml = await pkg.part(path);
    for (const item of revisions(xml, path)) items.push(item);
  }
  return { items, zip: pkg.zip };
}
export function NativeChanges({ notice }) {
  const [source, set] = useState<File>(),
    [changes, list] = useState<ReturnType<typeof revisions>>([]),
    [choices, choose] = useState({}),
    [busy, lock] = useState(false);
  async function write() {
    lock(true);
    try {
      const { items, zip } = await inspect(source);
      const modified = new Map<string, Document>();
      items.forEach(({ el, path, inserted, supported, format }, i) => {
        if (!supported || !choices[i]) return;
        modified.set(path, el.ownerDocument);
        if (format) {
          if (choices[i] === "accept") el.remove();
          else
            el.parentElement.replaceWith(el.firstElementChild.cloneNode(true));
          return;
        }
        if ((choices[i] === "accept") !== inserted) {
          el.remove();
          return;
        }
        if (!inserted)
          for (const old of all(el, "delText")) {
            const t = el.ownerDocument.createElementNS(W, "w:t");
            for (const a of Array.from(old.attributes))
              t.setAttributeNS(a.namespaceURI, a.name, a.value);
            t.textContent = old.textContent;
            old.replaceWith(t);
          }
        el.replaceWith(...Array.from(el.childNodes));
      });
      for (const [path, doc] of modified)
        zip.file(path, new XMLSerializer().serializeToString(doc));
      await download(
        "Reviewed " + source.name,
        await zip.generateAsync({ type: "blob", compression: "DEFLATE" }),
      );
    } catch (e) {
      notice(e.message);
    } finally {
      lock(false);
    }
  }
  return (
    <details>
      <summary>Original Word changes</summary>
      <small>
        Review a separate DOCX directly. Current editor changes are excluded.
        Unresolved changes and private metadata stay in the copy. Complex
        changes are read-only.
      </small>
      <label className="pick">
        Inspect DOCX
        <input
          disabled={busy}
          type="file"
          aria-label="Inspect Word changes"
          accept=".docx"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            lock(true);
            set(undefined);
            choose({});
            list([]);
            try {
              const { items } = await inspect(file);
              list(items);
              set(file);
            } catch (err) {
              notice(err.message);
            } finally {
              lock(false);
            }
          }}
        />
      </label>
      {source && (
        <p>
          {source.name} · {changes.length} revisions
        </p>
      )}
      {changes.map((c, i) => (
        <div key={i}>
          <strong>
            {c.kind} #{c.id} · {c.author}
          </strong>
          <small>
            {c.path.slice(5)} · {c.date}
          </small>
          {c.detail && <p>{c.detail}</p>}
          <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
            {c.text}
          </p>
          <select
            aria-label={"Decision " + (i + 1)}
            disabled={!c.supported || busy}
            value={choices[i] ?? ""}
            onChange={(e) => choose({ ...choices, [i]: e.target.value })}
          >
            <option value="">
              {c.supported ? "Keep pending" : "Read only"}
            </option>
            <option value="accept">Accept</option>
            <option value="reject">Reject</option>
          </select>
        </div>
      ))}
      {source && (
        <button
          disabled={busy || !Object.values(choices).some(Boolean)}
          onClick={write}
        >
          Save reviewed copy
        </button>
      )}
    </details>
  );
}

// Each HTML text node has a fixed interval in the original paragraph. Preserve
// the run boundaries inside that interval even if the importer merged runs.
function amend(parts: Element[], a: string[], b: string[]) {
  const out = parts.map(() => "");
  let run = 0,
    pos = 0;
  function advance() {
    while (run < parts.length - 1 && pos >= parts[run].textContent.length) {
      pos -= parts[run].textContent.length;
      run++;
    }
  }
  a.forEach((s, i) => {
    advance();
    let target = run;
    const diff = diffChars(s, b[i], { maxEditLength: 4096 });
    if (!diff) throw Error("Edit too large for original layout.");
    for (const d of diff) {
      if (d.added) {
        out[target] += d.value;
        continue;
      }
      if (d.removed) {
        advance();
        target = run;
      }
      for (const ch of d.value) {
        advance();
        if (!d.removed) {
          out[run] += ch;
          target = run;
        }
        pos += ch.length;
      }
    }
  });
  parts.forEach((t, i) => {
    if (t.textContent !== out[i]) {
      t.textContent = out[i];
      t.setAttributeNS(
        "http://www.w3.org/XML/1998/namespace",
        "xml:space",
        "preserve",
      );
    }
  });
}
export async function patchText(
  file: File,
  before: HTMLElement,
  after: HTMLElement,
) {
  const pkg = await read(file);
  function nodes(root: HTMLElement) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT),
      list: Text[] = [];
    while (w.nextNode()) list.push(w.currentNode as Text);
    return list;
  }
  function fail(): never {
    throw Error(
      "Cannot safely match this edit to a plain Word paragraph. Use ordinary DOCX export.",
    );
  }
  const a = nodes(before),
    b = nodes(after);
  if (a.length !== b.length) fail();
  const selector = "p,h1,h2,h3,h4,h5,h6";
  const groups = new Map<
    Element,
    { from: string[]; to: string[]; key: string }
  >();
  for (let i = 0; i < a.length; i++) {
    const p = a[i].parentElement.closest(selector);
    if (!p) {
      if (a[i].data !== b[i].data) fail();
      continue;
    }
    if (!groups.has(p)) groups.set(p, { from: [], to: [], key: p.textContent });
    const g = groups.get(p);
    g.from.push(a[i].data);
    g.to.push(b[i].data);
    a[i].data = b[i].data;
  }
  if (before.innerHTML !== after.innerHTML) fail();
  const paragraphs = all(pkg.xml, "p").map((p) => ({
    p,
    key: all(p, "t")
      .map((t) => t.textContent)
      .join(""),
  }));
  const html = [...groups.values()];
  const aligned =
    html.length === paragraphs.length &&
    html.every((g, i) => g.key === paragraphs[i].key);
  let count = 0;
  html.forEach((g, i) => {
    if (g.from.every((s, j) => s === g.to[j])) return;
    if (
      !g.key ||
      g.key !== g.from.join("") ||
      g.to.some((s) => /[\r\n\t]/.test(s))
    )
      fail();
    const matches = aligned
      ? [paragraphs[i]]
      : paragraphs.filter((p) => p.key === g.key);
    if (
      matches.length !== 1 ||
      (!aligned && html.filter((h) => h.key === g.key).length !== 1)
    )
      fail();
    const p = matches[0].p;
    if (
      !word(p.parentElement, "body", "tc") ||
      !simple(p, "t") ||
      all(p, "rPrChange").length
    )
      fail();
    amend(all(p, "t"), g.from, g.to);
    count++;
  });
  if (!count) fail();
  await save(pkg, "Copy " + file.name);
}
