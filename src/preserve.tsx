import React, { useRef, useState } from "react";
import JSZip from "jszip";
import { FilePenLine, X } from "lucide-react";
import { download } from "./model";
const all = (n, tag): Element[] =>
  Array.from(n?.getElementsByTagNameNS("*", tag) ?? []);
const child = (n, tag): Element =>
  Array.from<Element>(n.children).find((x) => x.localName === tag);
type Entry = {
  label: string;
  value: string;
  numeric: boolean;
  path: string;
  write: (v: string) => void;
};
async function read(file: File) {
  const ext = file.name.split(".").pop().toLowerCase();
  if (
    !["docx", "docm", "xlsx", "xlsm", "pptx", "pptm"].includes(ext) ||
    file.size > 64000000
  )
    throw Error("Choose a DOCX, DOCM, XLSX, XLSM, PPTX or PPTM under 64 MB.");
  const zip = await JSZip.loadAsync(file);
  const paths = Object.keys(zip.files);
  if (paths.some((p) => /^_xmlsignatures\//i.test(p)))
    throw Error("Editing would invalidate the package signature.");
  if (
    paths.length > 5000 ||
    paths.reduce(
      (n, k) => n + ((zip.files[k] as any)._data?.uncompressedSize || 0),
      0,
    ) > 160000000
  )
    throw Error("File is too large to inspect.");
  const docs = new Map<string, XMLDocument>();
  async function xml(path) {
    const part = zip.file(path);
    if (!part) throw Error("Missing Office part " + path);
    const raw = await part.async("string");
    if (/<!DOCTYPE/i.test(raw)) throw Error("Unsupported XML declaration");
    const doc = new DOMParser().parseFromString(raw, "application/xml");
    if (all(doc, "parsererror").length)
      throw Error("Unreadable XML in " + path);
    docs.set(path, doc);
    return doc;
  }
  const entries: Entry[] = [];
  const slides = ext.startsWith("ppt");
  const word = ext.startsWith("doc");
  const macro = paths.some((p) => /vbaProject\.bin$/i.test(p));
  if (macro && !ext.endsWith("m"))
    throw Error("The macro project does not match this extension.");
  const text = (n: Element, v: string) => {
    n.setAttributeNS(
      "http://www.w3.org/XML/1998/namespace",
      "xml:space",
      "preserve",
    );
    n.textContent = v;
  };
  const book = "xl/workbook.xml";
  let skipped = 0;
  if (slides) {
    const doc = await xml("ppt/presentation.xml");
    if (all(doc, "modifyVerifier").length)
      throw Error("Presentation has editing restrictions.");
    const ids = all(doc, "sldIdLst")[0];
    if (!ids) throw Error("Presentation has no slide list.");
    const rels = async (path) =>
      new Map(
        all(await xml(path), "Relationship")
          .filter((n) => n.getAttribute("TargetMode") !== "External")
          .map((n) => [n.getAttribute("Id"), n.getAttribute("Target") || ""]),
      );
    const links = await rels("ppt/_rels/presentation.xml.rels");
    async function runs(path: string, label: string) {
      if (docs.has(path)) return;
      const root = await xml(path);
      let count = 0;
      for (const n of all(root, "t")) {
        if (
          !n.textContent ||
          !/\/drawingml\/(2006\/)?main$/.test(n.namespaceURI)
        )
          continue;
        if (
          n.parentElement?.localName !== "r" ||
          n.parentElement.parentElement?.localName !== "p"
        ) {
          skipped++;
          continue;
        }
        entries.push({
          path,
          label: label + " · Run " + ++count,
          numeric: false,
          value: n.textContent,
          write: (v) => {
            n.textContent = v;
          },
        });
      }
    }
    let page = 0;
    for (const id of Array.from(ids.children)) {
      if (id.localName !== "sldId") continue;
      page++;
      const rel = Array.from(id.attributes).find(
        (a) =>
          a.localName === "id" && a.namespaceURI?.endsWith("/relationships"),
      );
      const target = links.get(rel?.value) || "";
      const part = target.match(/^(?:\/ppt\/)?slides\/(slide\d+\.xml)$/)?.[1];
      if (!part) {
        skipped++;
        continue;
      }
      await runs("ppt/slides/" + part, "Slide " + page);
      const path = "ppt/slides/_rels/" + part + ".rels";
      if (!zip.file(path)) continue;
      for (const ref of (await rels(path)).values()) {
        const note = ref.match(
          /^(?:\.\.\/|\/ppt\/)notesSlides\/(notesSlide\d+\.xml)$/,
        )?.[1];
        if (note) await runs("ppt/notesSlides/" + note, "Notes " + page);
      }
    }
  } else if (word) {
    if (!zip.file("word/document.xml")) throw Error("No Word document found.");
    if (
      zip.file("word/settings.xml") &&
      all(await xml("word/settings.xml"), "documentProtection").some(
        (n) => !["0", "false", "off"].includes(n.getAttribute("w:enforcement")),
      )
    )
      throw Error("Document has editing restrictions.");
    for (const path of paths
      .filter((p) =>
        /^word\/(document|header\d+|footer\d+|footnotes|endnotes)\.xml$/.test(
          p,
        ),
      )
      .sort()) {
      const doc = await xml(path);
      let field = 0;
      for (const [i, p] of all(doc, "p").entries()) {
        if (!/\/wordprocessingml\/(2006\/)?main$/.test(p.namespaceURI))
          continue;
        let j = 0;
        for (const n of Array.from(
          p.getElementsByTagNameNS(p.namespaceURI, "*"),
        )) {
          if (n.parentElement?.closest("p") !== p) continue;
          if (n.localName === "fldChar") {
            const t = n.getAttribute("w:fldCharType");
            if (t === "begin") field++;
            if (t === "end") field = Math.max(0, field - 1);
          }
          if (n.localName !== "t" || !n.textContent) continue;
          let a = n.parentElement,
            blocked = !!field;
          while (a) {
            if (["fldSimple", "sdt", "del", "moveFrom"].includes(a.localName))
              blocked = true;
            a = a.parentElement;
          }
          if (blocked) {
            skipped++;
            continue;
          }
          entries.push({
            path,
            label: path.slice(5, -4) + " · ¶" + (i + 1) + " · " + ++j,
            value: n.textContent,
            numeric: false,
            write: (v) => text(n, v),
          });
        }
      }
    }
  } else {
    const wb = await xml(book);
    const links = all(await xml("xl/_rels/workbook.xml.rels"), "Relationship");
    const strings = zip.file("xl/sharedStrings.xml")
      ? all(await xml("xl/sharedStrings.xml"), "si")
      : [];
    for (const sheet of all(wb, "sheet")) {
      const rel = links.find(
        (n) => n.getAttribute("Id") === sheet.getAttribute("r:id"),
      );
      if (!rel || sheet.getAttribute("state") === "veryHidden") continue;
      const raw = rel.getAttribute("Target") || "";
      const path = raw.startsWith("/") ? raw.slice(1) : "xl/" + raw;
      if (!/^xl\/worksheets\/[^/]+\.xml$/.test(path)) continue;
      const ws = await xml(path);
      if (all(ws, "sheetProtection").length) {
        skipped++;
        continue;
      }
      for (const c of all(all(ws, "sheetData")[0], "c")) {
        const node = child(c, "v"),
          type = c.getAttribute("t") || "n";
        if (child(c, "f") || c.hasAttribute("cm") || c.hasAttribute("vm")) {
          skipped++;
          continue;
        }
        const src =
          type === "s"
            ? strings[Number(node?.textContent)]
            : type === "inlineStr"
              ? child(c, "is")
              : null;
        const numeric = type === "n";
        if (numeric ? !node : !src || !child(src, "t") || child(src, "r")) {
          skipped++;
          continue;
        }
        const value = numeric ? node.textContent : child(src, "t").textContent;
        entries.push({
          path,
          label: sheet.getAttribute("name") + " · " + c.getAttribute("r"),
          value,
          numeric,
          write: (v) => {
            if (numeric) {
              node.textContent = v;
              return;
            }
            // Shared strings may be referenced by other cells. Detach just this one.
            const inline = ws.createElementNS(c.namespaceURI, "is"),
              t = ws.createElementNS(c.namespaceURI, "t");
            text(t, v);
            inline.append(t);
            c.setAttribute("t", "inlineStr");
            (node || src).replaceWith(inline);
          },
        });
      }
    }
  }
  if (!entries.length)
    throw Error("No supported editable text or numeric values found.");
  async function save(edits: Map<number, string>) {
    const changed = new Set<string>();
    for (const [i, v] of edits) {
      if (
        entries[i].numeric &&
        (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v) ||
          !Number.isFinite(+v))
      )
        throw Error("Enter a number for " + entries[i].label);
      if (v.length > 32767 || /[\x00-\x08\x0B-\x1F]/.test(v))
        throw Error("Check text in " + entries[i].label);
    }
    for (const [i, v] of edits) {
      entries[i].write(v);
      changed.add(entries[i].path);
    }
    if (!word && !slides) {
      const wb = docs.get(book),
        root = wb.documentElement;
      let calc = child(root, "calcPr");
      if (!calc) {
        calc = wb.createElementNS(root.namespaceURI, "calcPr");
        root.insertBefore(
          calc,
          Array.from(root.children).find((c) =>
            [
              "oleSize",
              "customWorkbookViews",
              "pivotCaches",
              "smartTagPr",
              "smartTagTypes",
              "webPublishing",
              "fileRecoveryPr",
              "webPublishObjects",
              "extLst",
            ].includes(c.localName),
          ) || null,
        );
      }
      calc.setAttribute("fullCalcOnLoad", "1");
      calc.setAttribute("forceFullCalc", "1");
      changed.add(book);
    }
    for (const p of changed)
      zip.file(p, new XMLSerializer().serializeToString(docs.get(p)));
    return await download(
      file.name.slice(0, -5) + " - Edited." + ext,
      await zip.generateAsync({ type: "blob", compression: "DEFLATE" }),
    );
  }
  const embeddedModel =
    !word && paths.some((p) => /^xl\/model\/[^/]+\.data$/i.test(p));
  return {
    entries,
    macro,
    embeddedModel,
    slides,
    word,
    save,
    skipped,
    name: file.name,
    file,
  };
}
export function Preserve({ notice }) {
  const picker = useRef<HTMLInputElement>(null);
  const [model, set] = useState<Awaited<ReturnType<typeof read>>>(null),
    [busy, wait] = useState(false),
    [query, search] = useState(""),
    [offset, page] = useState(0),
    [edits, edit] = useState(new Map<number, string>());
  const hits = React.useMemo(
    () =>
      model?.entries
        .map((e, i) => i)
        .filter((i) =>
          (model.entries[i].label + " " + model.entries[i].value)
            .toLowerCase()
            .includes(query.toLowerCase()),
        ) || [],
    [query, model],
  );
  return (
    <>
      <input
        type="file"
        ref={picker}
        hidden
        aria-label="Original Office file"
        accept=".docx,.docm,.xlsx,.xlsm,.pptx,.pptm"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          wait(true);
          try {
            set(await read(f));
            edit(new Map());
            page(0);
            search("");
          } catch (e) {
            notice(e.message);
          } finally {
            wait(false);
          }
        }}
      />
      <button
        disabled={busy}
        onClick={() => picker.current.click()}
        title="Change text or cell values while retaining original Office parts"
      >
        <FilePenLine />
        {busy ? "Reading…" : "Edit a copy"}
      </button>
      {model && (
        <div className="shade" onKeyDown={(e) => e.stopPropagation()}>
          <section
            className="dialog preserve"
            role="dialog"
            aria-label="Edit a copy"
          >
            <div className="line10">
              <h2>{model.name}</h2>
              <div className="grow" />
              <button
                title="Close copy editor"
                disabled={busy}
                onClick={() => {
                  if (!edits.size || confirm("Discard unsaved changes?"))
                    set(null);
                }}
              >
                <X />
              </button>
            </div>
            <p>
              {model.slides
                ? "Edit text in slide and speaker note runs. Fields, artwork and slide masters stay in the original package. Check that longer text fits."
                : model.word
                  ? "Edit text runs individually to retain the original formatting. Fields and content controls are excluded."
                  : "Edit stored text and raw numbers. Dates may appear as serial numbers. Formulas and protected sheets are excluded. Recalculate formulas and refresh linked data in Excel."}
            </p>
            <small>
              Other parts, including external links, remain in the copy. Only
              edit files you trust.{" "}
              {model.embeddedModel &&
                "Power Pivot data retained. Refresh the model in Excel after editing source values. "}
              {model.macro &&
                "VBA is retained and never run here. Macros may run in Office."}
            </small>
            <div className="line10">
              <input
                aria-label="Filter original"
                placeholder="Find original text or address"
                value={query}
                onChange={(e) => {
                  search(e.target.value);
                  page(0);
                }}
              />
              <small>
                {hits.length} matches · {model.skipped} excluded items
              </small>
            </div>
            <div className="copyRows" key={offset}>
              {hits.slice(offset, offset + 60).map((i) => {
                const e = model.entries[i];
                return (
                  <label key={i}>
                    <span>{e.label}</span>
                    <input
                      disabled={busy}
                      aria-label={e.label}
                      title={e.value}
                      value={edits.get(i) ?? e.value}
                      onChange={(event) => {
                        const m = new Map(edits),
                          v = event.target.value;
                        if (v === e.value) m.delete(i);
                        else m.set(i, v);
                        edit(m);
                      }}
                    />
                  </label>
                );
              })}
            </div>
            <div className="line10">
              <button disabled={!offset} onClick={() => page(offset - 60)}>
                Previous
              </button>
              <button
                disabled={offset + 60 >= hits.length}
                onClick={() => page(offset + 60)}
              >
                Next
              </button>
              <div className="grow" />
              <small>{edits.size} changes</small>
              <button
                className="primary"
                disabled={busy || !edits.size}
                onClick={async () => {
                  wait(true);
                  try {
                    const fresh = await read(model.file);
                    const result = await fresh.save(edits);
                    if (result !== false) set(null);
                  } catch (e) {
                    notice(e.message);
                  } finally {
                    wait(false);
                  }
                }}
              >
                Save edited copy
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

// The original package is authoritative. Reuse the same value-only writer
// as Edit a copy, with explicit validation against the imported sheet grid.
async function planModelCopy(source, sheets) {
  if (
    source.sheets.length !== sheets.length ||
    source.sheets.some((s, i) => s.name !== sheets[i].name)
  )
    throw Error(
      "Restore the original sheet names, order and number of sheets to save a Power Pivot copy.",
    );
  const original = await read(source.file);
  if (!original.embeddedModel)
    throw Error("No embedded Power Pivot model found.");
  const indices = new Map(original.entries.map((entry, i) => [entry.label, i]));
  const changes = new Map<number, string>();
  const problems: string[] = [];
  for (const [i, sheet] of sheets.entries()) {
    const before = source.sheets[i].cells;
    const after = sheet.cells;
    for (const key of new Set([
      ...Object.keys(before),
      ...Object.keys(after),
    ])) {
      const old = before[key],
        value = after[key];
      if (old === value || (old == null && value === "")) continue;
      const label = sheet.name + " · " + key;
      const index = indices.get(label);
      const entry = original.entries[index];
      if (
        !entry ||
        typeof old !== typeof value ||
        value === "" ||
        (entry.numeric
          ? !Number.isFinite(value) ||
            typeof old !== "number" ||
            Number(entry.value) !== old
          : typeof value !== "string" ||
            value.startsWith("=") ||
            value.startsWith("'=") ||
            old !== entry.value)
      ) {
        problems.push(label);
        continue;
      }
      changes.set(index, String(value));
    }
  }
  if (problems.length)
    throw Error(
      "Cannot save " +
        problems.length +
        " unsupported cell change(s) including " +
        problems.slice(0, 5).join(", ") +
        ". Restore those cells first. Only replace existing plain text or numeric values with the same type.",
    );
  if (!changes.size)
    throw Error(
      "No changed text or numbers. Edit an existing worksheet value first.",
    );
  return { original, changes };
}
export function ModelCopy({ source, sheets, close }) {
  const dialog = useRef<HTMLDialogElement>(null);
  React.useLayoutEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  const [plan, setPlan] = useState<Awaited<ReturnType<typeof planModelCopy>>>();
  const [error, fail] = useState("");
  const [saving, setSaving] = useState(false);
  const [offset, move] = useState(0);
  React.useEffect(() => {
    let active = true;
    setPlan(undefined);
    fail("");
    move(0);
    planModelCopy(source, sheets).then(
      (result) => {
        if (active) setPlan(result);
      },
      (err) => {
        if (active) fail(err.message);
      },
    );
    return () => {
      active = false;
    };
  }, [source, sheets]);
  const count = plan?.changes.size ?? 0;
  const page = 30;
  return (
    <dialog
      ref={dialog}
      className="dialog preserve modelCopy"
      aria-label="Power Pivot copy"
      onCancel={(e) => {
        e.preventDefault();
        if (!saving) close();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <h2>Power Pivot copy</h2>
      <p>
        Copy of <strong>{source.file.name}</strong>. Only the listed cell values
        change. Formatting edits, new objects and Omega reports stay in your
        project.
      </p>
      <p>
        The embedded model, PivotTables and links are retained without refresh.
        Their stored results may be out of date. Use trusted files only.
        {source.file.name.toLowerCase().endsWith(".xlsm")
          ? " Macros are retained and may run in other applications."
          : ""}
      </p>
      {error ? (
        <p role="alert">{error}</p>
      ) : !plan ? (
        <p>Checking original workbook…</p>
      ) : (
        <>
          <div className="copyRows">
            <table className="modelChanges">
              <thead>
                <tr>
                  <th>Cell</th>
                  <th>Original value</th>
                  <th>New value</th>
                </tr>
              </thead>
              <tbody>
                {Array.from(plan.changes)
                  .slice(offset, offset + page)
                  .map(([i, v]) => (
                    <tr key={i}>
                      <td>{plan.original.entries[i].label}</td>
                      <td>{plan.original.entries[i].value}</td>
                      <td>{v}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <div className="line10">
            <small>
              {count} changed {count === 1 ? "cell" : "cells"}
            </small>
            {count > page && (
              <>
                <button disabled={!offset} onClick={() => move(offset - page)}>
                  Previous
                </button>
                <span>
                  {offset + 1}–{Math.min(offset + page, count)}
                </span>
                <button
                  disabled={offset + page >= count}
                  onClick={() => move(offset + page)}
                >
                  Next
                </button>
              </>
            )}
          </div>
        </>
      )}
      <div className="line10">
        <div className="grow" />
        <button disabled={saving} onClick={close}>
          Cancel
        </button>
        <button
          className="primary"
          disabled={!plan || saving || !!error}
          onClick={async () => {
            setSaving(true);
            try {
              const saved = await plan.original.save(plan.changes);
              if (saved !== false) close();
            } catch (e) {
              fail(e.message);
            } finally {
              setSaving(false);
            }
          }}
        >
          {saving ? "Saving…" : "Save Power Pivot copy"}
        </button>
      </div>
    </dialog>
  );
}
