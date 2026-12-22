import { NativeChanges } from "./nativeWord";
import { originalCopy } from "./writerPlus";
import { resolved } from "./styleLinks";
import { Paragraphs, paragraphTargets } from "./paragraphs";
import { Pilcrow } from "lucide-react";
import { AccessCheck } from "./checks";
import { SectionTools, Equations, Grammar } from "./manuscriptTools";
import { Accessibility, Sigma, SpellCheck, FileStack } from "lucide-react";
import React, { useState, useMemo } from "react";
import {
  Bookmark,
  Mail,
  FilePenLine,
  LayoutTemplate,
  X,
  ArrowRight,
} from "lucide-react";
import { parse } from "./review";
import { download } from "./model";
import { word } from "./files";
import JSZip from "jszip";
import { diffWordsWithSpace } from "diff";
const modes = [
  [Bookmark, "References"],
  [Accessibility, "Accessibility"],
  [Pilcrow, "Paragraphs"],
  [LayoutTemplate, "Pagination"],
  [FileStack, "Sections"],
  [Sigma, "Equations"],
  [SpellCheck, "Grammar"],
  [Mail, "Mail merge"],
  [FilePenLine, "Revisions"],
];
export const bookmarkName = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;
function revisions(data, author) {
  const old = parse(data.baseline),
    edited = parse(data.html);
  const list = (root) =>
    Array.from<HTMLElement>(
      root.querySelectorAll("p,li,h1,h2,h3,h4,h5,h6,div,blockquote,pre"),
    ).filter(
      (n) => !n.querySelector("p,li,h1,h2,h3,h4,h5,h6,div,blockquote,pre"),
    );
  const a = list(old),
    b = list(edited);
  if (
    !b.length ||
    a.length !== b.length ||
    a.some((p, i) => p.tagName !== b[i].tagName) ||
    [old, edited].some((root) =>
      Array.from<Node>(root.childNodes).some(
        (n) => n.nodeType === 3 && n.textContent.trim(),
      ),
    )
  )
    throw Error(
      "Review export requires matching paragraphs. Use regular DOCX for structural changes.",
    );
  let count = 0;
  b.forEach((p, i) => {
    if (p.textContent === a[i].textContent) return;
    if (
      [p, a[i]].some((n) =>
        n.querySelector(
          "br,img,a,sup,[data-equation],[data-comment],[data-merge],[data-ref],[data-caption]",
        ),
      )
    )
      throw Error(
        "Review export supports changes in text-only paragraphs. Use regular DOCX for rich content.",
      );
    const parts = diffWordsWithSpace(a[i].textContent, p.textContent, {
      timeout: 1500,
    });
    if (!parts) throw Error("Paragraph too long for comparison");
    // Walk each version once. Copy the inline wrappers around each span of
    // text so an insertion inside bold or italic text retains its run formatting.
    function reader(root: HTMLElement) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode(),
        offset = 0;
      return (
        length: number,
        destination?: DocumentFragment,
        revision?: string,
      ) => {
        while (length && node) {
          const take = Math.min(length, node.textContent.length - offset);
          if (destination && take) {
            let piece: Node = document.createTextNode(
              node.textContent.slice(offset, offset + take),
            );
            if (revision) {
              const mark = document.createElement("span");
              mark.dataset.revision = revision;
              mark.append(piece);
              piece = mark;
              count++;
            }
            for (
              let parent = node.parentElement;
              parent && parent !== root;
              parent = parent.parentElement
            ) {
              const shell = parent.cloneNode(false);
              shell.appendChild(piece);
              piece = shell;
            }
            destination.append(piece);
          }
          length -= take;
          offset += take;
          if (offset === node.textContent.length) {
            node = walker.nextNode();
            offset = 0;
          }
        }
        if (length) throw Error("Review text changed during comparison");
      };
    }
    const original = reader(a[i]),
      current = reader(p),
      out = document.createDocumentFragment();
    for (const part of parts) {
      if (part.removed) original(part.value.length, out, "delete");
      else {
        if (!part.added) original(part.value.length);
        current(part.value.length, out, part.added ? "insert" : undefined);
      }
    }
    p.replaceChildren(out);
  });
  if (!count) throw Error("No changed paragraph text to export");
  return word({ ...data, html: edited.innerHTML }, author.trim() || "Editor");
}
async function records(file) {
  const X = await import("@e965/xlsx");
  const book = X.read(await file.arrayBuffer(), { raw: true, codepage: 65001 });
  const rows = X.utils.sheet_to_json<string[]>(
    book.Sheets[book.SheetNames[0]],
    { header: 1, defval: "", raw: false, blankrows: false },
  );
  const fields = (rows.shift() || []).map((s) => String(s).trim());
  if (
    !rows.length ||
    !fields.length ||
    fields.some((f) => !f || f.length > 80 || /[{}"\\]/.test(f)) ||
    new Set(fields).size !== fields.length
  )
    throw Error(
      "Use unique, nonblank column headings and at least one record.",
    );
  if (rows.length > 500) throw Error("Choose up to 500 recipients per batch.");
  return { fields, rows };
}
function personalize(data, source, index) {
  const root = parse(data.html);
  const fields = root.querySelectorAll<HTMLElement>("[data-merge]");
  if (!fields.length) throw Error("Insert a merge field at the cursor first.");
  fields.forEach((n) => {
    const pos = source.fields.indexOf(n.dataset.merge);
    if (pos < 0) throw Error("Missing column " + n.dataset.merge);
    n.replaceWith(String(source.rows[index][pos] ?? ""));
  });
  return { ...data, html: root.innerHTML };
}
export function WordTools({
  mode,
  show,
  el,
  data,
  update,
  cmd,
  range,
  sync,
  notice,
  name,
  close,
}) {
  const [id, setId] = useState(""),
    [kind, setKind] = useState("Figure"),
    [description, setDescription] = useState(""),
    [author, by] = useState("Editor"),
    [recipients, setSource] = useState(null),
    [criteria, filter] = useState({
      field: 0,
      op: "Contains",
      value: "",
      sort: -1,
      reverse: false,
    }),
    [excluded, exclude] = useState(new Set<number>()),
    [index, select] = useState(0),
    [progress, busy] = useState("");
  const [, refresh] = useState(0);
  const source = useMemo(() => {
    if (!recipients) return null;
    const { field, op, value, sort, reverse } = criteria;
    const key = value.trim().toLowerCase();
    const records = recipients.rows
      .map((row, id) => ({ row, id }))
      .filter(({ row }) => {
        const cell = String(row[field] ?? "")
          .trim()
          .toLowerCase();
        if (op === "Blank") return !cell;
        if (op === "Not blank") return !!cell;
        if (!key) return true;
        if (op === "Equals") return cell === key;
        if (op === "Not equal") return cell !== key;
        if (op === "Starts with") return cell.startsWith(key);
        if (op === "Greater than" || op === "Less than") {
          if (!cell || ![Number(cell), Number(key)].every(Number.isFinite))
            return false;
          return op === "Greater than"
            ? Number(cell) > Number(key)
            : Number(cell) < Number(key);
        }
        return cell.includes(key);
      });
    if (sort >= 0)
      records.sort(
        (a, b) =>
          (reverse ? -1 : 1) *
          String(a.row[sort] ?? "").localeCompare(
            String(b.row[sort] ?? ""),
            undefined,
            { numeric: true, sensitivity: "base" },
          ),
      );
    return {
      fields: recipients.fields,
      records,
      rows: records.filter((r) => !excluded.has(r.id)).map((r) => r.row),
    };
  }, [recipients, criteria, excluded]);
  function changeFilter(change) {
    select(0);
    filter({ ...criteria, ...change });
  }
  function resetFilters() {
    select(0);
    filter({ field: 0, op: "Contains", value: "", sort: -1, reverse: false });
    exclude(new Set());
  }

  React.useEffect(() => {
    const onSelect = () => refresh((v) => v + 1);
    const page = el.current;
    page.addEventListener("mouseup", onSelect);
    page.addEventListener("keyup", onSelect);
    return () => {
      page.removeEventListener("mouseup", onSelect);
      page.removeEventListener("keyup", onSelect);
    };
  }, [el]);
  const selected = mode === "Pagination" ? paragraphTargets(el, range) : [];
  const flow = [
    ["Keep with next", "breakAfter", "avoid"],
    ["Keep lines together", "breakInside", "avoid"],
    ["Page break before", "breakBefore", "page"],
    ["Widow and orphan control", "widows", "2"],
  ] as const;
  function setFlow(key: string, on: string, choice: "on" | "off" | "style") {
    const targets = paragraphTargets(el, range);
    if (!targets.length) throw Error("Select paragraphs in the document first");
    for (const p of targets) {
      const linked = resolved(data.namedStyles || [], p.dataset.namedStyle);
      const overrides = new Set(
        (p.dataset.styleOverrides || "").split(" ").filter(Boolean),
      );
      for (const k of key === "widows" ? ["widows", "orphans"] : [key]) {
        if (choice === "style") {
          p.style[k] = linked[k] || "";
          overrides.delete(k);
        } else {
          p.style[k] = choice === "on" ? on : key === "widows" ? "1" : "auto";
          overrides.add(k);
        }
      }
      if (overrides.size) p.dataset.styleOverrides = [...overrides].join(" ");
      else delete p.dataset.styleOverrides;
    }
    sync();
  }
  const root = useMemo(() => parse(data.html), [data.html]);
  const marks = Array.from<HTMLElement>(
    root.querySelectorAll("[data-bookmark]"),
  );
  function patch(o) {
    update({ ...data, ...o });
  }
  function paragraph() {
    const node = range.current?.startContainer;
    const p = (node?.nodeType === 1 ? node : node?.parentElement)?.closest(
      "p,h1,h2,h3,h4,h5,h6,li,div,blockquote",
    );
    if (!p || p === el.current || !el.current.contains(p))
      throw Error("Click inside a paragraph first");
    return p;
  }
  async function act(fn) {
    try {
      await fn();
    } catch (e) {
      notice(e.message);
    } finally {
      busy("");
    }
  }
  const button = (title, fn, cls = "") => (
    <button className={cls} disabled={!!progress} onClick={() => act(fn)}>
      {title}
    </button>
  );
  function insert(key, value, label) {
    if (!range.current || !el.current.contains(range.current.startContainer))
      throw Error("Click in the document to place the field.");
    const span = document.createElement("span");
    span.dataset[key] = value;
    span.textContent = label;
    cmd("insertHTML", span.outerHTML + "&nbsp;");
  }
  function renumber() {
    const numbers = { Figure: 0, Table: 0, Equation: 0 },
      links = new Map();
    el.current.querySelectorAll("[data-caption]").forEach((n) => {
      const k = n.dataset.caption;
      if (Object.hasOwn(numbers, k)) n.textContent = k + " " + ++numbers[k];
    });
    el.current
      .querySelectorAll("[data-bookmark]")
      .forEach((n) => links.set(n.dataset.bookmark, n.textContent));
    el.current
      .querySelectorAll("[data-ref]")
      .forEach(
        (n) =>
          (n.textContent = links.get(n.dataset.ref) || "[Missing reference]"),
      );
    sync();
  }
  async function batch() {
    const zip = new JSZip();
    let size = 0;
    for (let i = 0; i < source.rows.length; i++) {
      busy("Creating " + (i + 1) + " of " + source.rows.length);
      const doc = await word(personalize(data, source, i));
      size += doc.size;
      if (size > 200000000)
        throw Error(
          "Batch exceeds 200 MB. Use fewer records or smaller pictures.",
        );
      zip.file(
        "Letter-" + String(i + 1).padStart(3, "0") + ".docx",
        await doc.arrayBuffer(),
      );
    }
    await download(
      name + " letters.zip",
      await zip.generateAsync({ type: "blob" }),
    );
  }
  return (
    <aside className="panel wordPanel">
      <div className="row">
        <h2>Word tools</h2>
        <div className="grow" />
        <button title="Close Word tools" onClick={close}>
          <X />
        </button>
      </div>
      <div className="wordModes">
        {modes.map(([Icon, t]: any) => (
          <button
            key={t}
            className={mode === t ? "chosen" : ""}
            onClick={() => show(t)}
          >
            <Icon />
            {t}
          </button>
        ))}
      </div>
      {mode === "Paragraphs" && (
        <Paragraphs {...{ el, range, sync, notice, data }} />
      )}
      {mode === "Accessibility" && <AccessCheck {...{ el, sync, data }} />}
      {mode === "Equations" && (
        <Equations {...{ el, range, cmd, sync, notice, data }} />
      )}
      {mode === "Grammar" && <Grammar {...{ el, sync }} />}
      {mode === "Sections" && (
        <SectionTools {...{ el, paragraph, sync, notice, data }} />
      )}
      {mode === "References" && (
        <>
          <h3>Paragraph bookmarks</h3>
          <input
            aria-label="Bookmark name"
            placeholder="Bookmark name"
            value={id}
            onChange={(e) => setId(e.target.value)}
          />
          {button(
            "Add bookmark",
            () => {
              const p = paragraph();
              if (
                !bookmarkName.test(id) ||
                marks.some(
                  (n) => n.dataset.bookmark.toLowerCase() === id.toLowerCase(),
                )
              )
                throw Error(
                  "Use a unique name starting with a letter, up to 40 letters, numbers or underscores.",
                );
              if (p.dataset.bookmark || p.querySelector("[data-ref]"))
                throw Error("Choose an unmarked paragraph without references");
              p.dataset.bookmark = id;
              sync();
              setId("");
            },
            "primary",
          )}
          {marks.map((n, i) => (
            <div className="markRow" key={i}>
              <button
                title="Go to bookmark"
                onClick={() =>
                  el.current
                    .querySelectorAll("[data-bookmark]")
                    [i]?.scrollIntoView({ block: "center" })
                }
              >
                <Bookmark />
                {n.querySelector("[data-caption]")?.textContent ||
                  n.dataset.bookmark}
              </button>
              {button("Insert ref", () => {
                if (paragraph().closest("[data-bookmark]"))
                  throw Error("Choose a paragraph outside a bookmark");
                insert("ref", n.dataset.bookmark, n.textContent);
              })}
              <button
                title="Remove bookmark"
                onClick={() => {
                  el.current
                    .querySelectorAll("[data-bookmark]")
                    [i].removeAttribute("data-bookmark");
                  renumber();
                }}
              >
                <X />
              </button>
            </div>
          ))}
          <h3>Numbered captions</h3>
          <select
            aria-label="Caption label"
            value={kind}
            onChange={(e) => setKind(e.target.value)}
          >
            {["Figure", "Table", "Equation"].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <input
            aria-label="Caption text"
            placeholder="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          {button("Caption below paragraph", () => {
            const p = paragraph(),
              c = document.createElement("p"),
              label = document.createElement("span");
            c.dataset.bookmark =
              "Caption_" + crypto.randomUUID().replaceAll("-", "").slice(0, 8);
            label.dataset.caption = kind;
            c.append(label, description ? " — " + description : "");
            p.after(c);
            renumber();
            setDescription("");
          })}
          {button("Update references", renumber)}
          <small>
            Cross-references show the bookmarked paragraph. Refresh after
            editing. Word can update REF and SEQ fields with Ctrl+A, F9.
          </small>
        </>
      )}
      {mode === "Pagination" && (
        <>
          <h3>
            {selected.length > 1
              ? selected.length + " selected paragraphs"
              : "Selected paragraph"}
          </h3>
          {flow.map(([title, key, on]) => {
            const states = new Set(
              selected.map((p) =>
                p.style[key]
                  ? p.style[key] === on
                  : key === "widows" && !!data.widows,
              ),
            );
            return (
              <div
                key={key}
                className="flowRow"
                role="group"
                aria-label={title}
              >
                <span>
                  {title}
                  {states.size > 1 ? " (mixed)" : ""}
                </span>
                {(["on", "off", "style"] as const).map((choice) => (
                  <button
                    key={choice}
                    disabled={!selected.length || !!progress}
                    aria-pressed={
                      choice === "style"
                        ? undefined
                        : states.size > 1
                          ? "mixed"
                          : states.has(choice === "on")
                    }
                    className={
                      states.size === 1 &&
                      choice !== "style" &&
                      states.has(choice === "on")
                        ? "chosen"
                        : ""
                    }
                    title={
                      choice === "style"
                        ? "Restore style or document default"
                        : title + " " + choice
                    }
                    onClick={() => act(() => setFlow(key, on, choice))}
                  >
                    {choice === "on"
                      ? "On"
                      : choice === "off"
                        ? "Off"
                        : "Reset"}
                  </button>
                ))}
              </div>
            );
          })}
          <small>
            Select one or more paragraphs. Reset restores the linked style or
            document default for that setting.
          </small>
          {window.office?.printBytes &&
            button("Count printed pages", async () => {
              busy("Counting pages");
              await document.fonts.ready;
              const { PDFDocument } = await import("pdf-lib");
              const pdf = await PDFDocument.load(
                await window.office.printBytes(),
              );
              notice(
                pdf.getPageCount() + " printed pages · current PDF layout",
              );
            })}
          <h3>Page numbering</h3>
          <small>
            Section counts appear in DOCX and Book layout. For PDF with section
            counts, use Export book PDF.
          </small>
          <label>
            Page numbers
            <input
              type="checkbox"
              checked={!!data.numbers}
              onChange={(e) =>
                patch({
                  numbers: e.target.checked,
                  sectionCount: e.target.checked && !!data.sectionCount,
                  pageCount: e.target.checked && data.pageCount,
                })
              }
            />
          </label>
          <label>
            Include page count
            <input
              type="checkbox"
              checked={!!data.pageCount}
              onChange={(e) =>
                patch({ pageCount: e.target.checked, numbers: true })
              }
            />
          </label>
          <label>
            Include section page count
            <input
              type="checkbox"
              aria-label="Include section page count"
              checked={!!data.sectionCount}
              onChange={(e) =>
                patch({ sectionCount: e.target.checked, numbers: true })
              }
            />
          </label>
          <label>
            Different first page
            <input
              type="checkbox"
              checked={!!data.titlePage}
              onChange={(e) => patch({ titlePage: e.target.checked })}
            />
          </label>
          <label>
            Different odd and even pages
            <input
              type="checkbox"
              checked={!!data.evenAndOddHeaders}
              onChange={(e) =>
                patch({
                  evenAndOddHeaders: e.target.checked,
                  evenHeader: data.evenHeader ?? data.header ?? "",
                  evenFooter: data.evenFooter ?? data.footer ?? "",
                  evenNumbers: data.evenNumbers ?? !!data.numbers,
                  evenPageCount: data.evenPageCount ?? !!data.pageCount,
                  evenSectionCount:
                    data.evenSectionCount ?? !!data.sectionCount,
                })
              }
            />
          </label>
          {data.evenAndOddHeaders && (
            <>
              <small>
                Header, Footer and Page numbers now apply to odd pages.
              </small>
              <input
                aria-label="Even page header"
                placeholder="Even page header"
                value={data.evenHeader || ""}
                onChange={(e) => patch({ evenHeader: e.target.value })}
              />
              <input
                aria-label="Even page footer"
                placeholder="Even page footer"
                value={data.evenFooter || ""}
                onChange={(e) => patch({ evenFooter: e.target.value })}
              />
              <label>
                Even page numbers
                <input
                  type="checkbox"
                  checked={!!data.evenNumbers}
                  onChange={(e) =>
                    patch({
                      evenNumbers: e.target.checked,
                      evenSectionCount:
                        e.target.checked && !!data.evenSectionCount,
                      evenPageCount: e.target.checked && data.evenPageCount,
                    })
                  }
                />
              </label>
              <label>
                Include even page count
                <input
                  type="checkbox"
                  checked={!!data.evenPageCount}
                  onChange={(e) =>
                    patch({
                      evenPageCount: e.target.checked,
                      evenNumbers: true,
                    })
                  }
                />
              </label>
              <label>
                Include even section page count
                <input
                  type="checkbox"
                  aria-label="Include even section page count"
                  checked={!!data.evenSectionCount}
                  onChange={(e) =>
                    patch({
                      evenSectionCount: e.target.checked,
                      evenNumbers: true,
                    })
                  }
                />
              </label>
            </>
          )}
          {data.titlePage && (
            <>
              <input
                placeholder="First page header"
                value={data.firstHeader || ""}
                onChange={(e) => patch({ firstHeader: e.target.value })}
              />
              <input
                placeholder="First page footer"
                value={data.firstFooter || ""}
                onChange={(e) => patch({ firstFooter: e.target.value })}
              />
              <label>
                First page number
                <input
                  type="checkbox"
                  aria-label="Show first page number"
                  checked={!!data.firstNumbers}
                  onChange={(e) =>
                    patch({
                      firstNumbers: e.target.checked,
                      firstSectionCount:
                        e.target.checked && !!data.firstSectionCount,
                      firstPageCount: e.target.checked && !!data.firstPageCount,
                    })
                  }
                />
              </label>
              <label>
                Include page count
                <input
                  type="checkbox"
                  aria-label="Include first page count"
                  checked={!!data.firstPageCount}
                  onChange={(e) =>
                    patch({
                      firstNumbers: true,
                      firstPageCount: e.target.checked,
                    })
                  }
                />
              </label>
              <label>
                Include first section page count
                <input
                  type="checkbox"
                  aria-label="Include first section page count"
                  checked={!!data.firstSectionCount}
                  onChange={(e) =>
                    patch({
                      firstSectionCount: e.target.checked,
                      firstNumbers: true,
                    })
                  }
                />
              </label>
            </>
          )}
        </>
      )}
      {mode === "Mail merge" && (
        <>
          <h3>Recipient list</h3>
          <small>
            Choose CSV or XLSX. The first row of the first sheet supplies field
            names. Recipient data stays in this panel until you close it.
          </small>
          <input
            type="file"
            aria-label="Recipients"
            accept=".csv,.xlsx"
            disabled={!!progress}
            onChange={(e) => {
              const file = e.target.files[0];
              if (file)
                act(async () => {
                  setSource(null);
                  resetFilters();
                  setSource(await records(file));
                });
            }}
          />
          {source && (
            <>
              <details className="recipientFilter">
                <summary>
                  Edit recipient list ({source.rows.length} of{" "}
                  {recipients.rows.length})
                </summary>
                <fieldset disabled={!!progress}>
                  <label>
                    Filter field
                    <select
                      aria-label="Recipient filter field"
                      value={criteria.field}
                      onChange={(e) => changeFilter({ field: +e.target.value })}
                    >
                      {source.fields.map((s, i) => (
                        <option key={i} value={i}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Rule
                    <select
                      aria-label="Recipient rule"
                      value={criteria.op}
                      onChange={(e) => changeFilter({ op: e.target.value })}
                    >
                      {[
                        "Contains",
                        "Equals",
                        "Not equal",
                        "Starts with",
                        "Greater than",
                        "Less than",
                        "Blank",
                        "Not blank",
                      ].map((op) => (
                        <option key={op}>{op}</option>
                      ))}
                    </select>
                  </label>
                  {!criteria.op.endsWith("blank") &&
                    criteria.op !== "Blank" && (
                      <input
                        aria-label="Recipient filter value"
                        placeholder="Match value"
                        value={criteria.value}
                        onChange={(e) =>
                          changeFilter({ value: e.target.value })
                        }
                      />
                    )}
                  <label>
                    Sort by
                    <select
                      aria-label="Recipient sort"
                      value={criteria.sort}
                      onChange={(e) => changeFilter({ sort: +e.target.value })}
                    >
                      <option value="-1">File order</option>
                      {source.fields.map((s, i) => (
                        <option key={i} value={i}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Descending
                    <input
                      type="checkbox"
                      disabled={criteria.sort < 0}
                      checked={criteria.reverse}
                      onChange={(e) =>
                        changeFilter({ reverse: e.target.checked })
                      }
                    />
                  </label>
                  <button onClick={resetFilters}>Reset recipients</button>
                  <div className="recipientRows">
                    {source.records.map(({ row, id }) => (
                      <label key={id}>
                        <input
                          aria-label={"Include record " + (id + 1)}
                          type="checkbox"
                          checked={!excluded.has(id)}
                          onChange={() => {
                            const ids = new Set(excluded);
                            if (ids.has(id)) ids.delete(id);
                            else ids.add(id);
                            select(0);
                            exclude(ids);
                          }}
                        />
                        {row.join(" · ")}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </details>
              {!source.rows.length ? (
                <p>
                  No recipients selected. Change the filters or include a
                  record.
                </p>
              ) : (
                <>
                  <div className="mergeFields">
                    {source.fields.map((f) => (
                      <button
                        key={f}
                        onClick={() => insert("merge", f, "«" + f + "»")}
                      >
                        <ArrowRight />
                        {f}
                      </button>
                    ))}
                  </div>
                  <label>
                    Preview record
                    <select
                      value={index}
                      onChange={(e) => select(+e.target.value)}
                    >
                      {source.rows.map((row, i) => (
                        <option key={i} value={i}>
                          {i + 1} · {row[0]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="letterPreview">
                    {root.querySelector("[data-merge]")
                      ? (() => {
                          try {
                            return Array.from(
                              parse(personalize(data, source, index).html)
                                .childNodes,
                              (n: Node) => n.textContent,
                            ).join("\n");
                          } catch (e) {
                            return e.message;
                          }
                        })()
                      : "Click in the document, then choose a field."}
                  </div>
                  {button("Save this letter", async () =>
                    download(
                      name + " " + (index + 1) + ".docx",
                      await word(personalize(data, source, index)),
                    ),
                  )}
                  {button(
                    "Export " + source.rows.length + " letters as ZIP",
                    batch,
                    "primary",
                  )}
                  <small>
                    Personalized files include current text and comments. Review
                    confidential content before sharing.
                  </small>
                </>
              )}
            </>
          )}
        </>
      )}
      {mode === "Revisions" && (
        <>
          <NativeChanges notice={notice} />
          <h3>Preserve original DOCX</h3>
          <small>
            Select the trusted original to save a copy with text edits in
            matching plain paragraphs. Layout settings come from the original.
            Hidden data, links and revision history remain.
          </small>
          <label className="pick">
            Save original-layout copy
            <input
              type="file"
              aria-label="Preserve original DOCX"
              accept=".docx"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f)
                  try {
                    await originalCopy(f, data);
                  } catch (err) {
                    notice(err.message);
                  }
              }}
            />
          </label>
          <h3>Word review copy</h3>
          <small>
            Record a starting version, then edit text in existing paragraphs.
            Export a separate DOCX containing Word insertions and deletions.
          </small>
          {data.baseline == null ? (
            button(
              "Start tracking",
              () => patch({ baseline: data.html }),
              "primary",
            )
          ) : (
            <>
              <label>
                Reviewer
                <input value={author} onChange={(e) => by(e.target.value)} />
              </label>
              <small>
                Text edits keep supported inline formatting. Paragraph structure
                must match. Formatting changes are not tracked. The review copy
                includes deleted text.
              </small>
              {button(
                "Export tracked DOCX",
                async () =>
                  download(
                    name + " review.docx",
                    await revisions(data, author),
                  ),
                "primary",
              )}
              <small>
                Use Review to accept or reject edits. Regular DOCX export uses
                the current text.
              </small>
            </>
          )}
        </>
      )}
      {progress && <small>{progress}</small>}
    </aside>
  );
}
