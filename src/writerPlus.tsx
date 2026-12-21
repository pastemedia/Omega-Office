import { resolved, props, runProps, refreshLinks } from "./styleLinks";
import React, { useState } from "react";
import { parse } from "./review";
import { download } from "./model";
import { patchText } from "./nativeWord";
import { diffArrays } from "diff";

export function recalc(root: HTMLElement) {
  for (const c of root.querySelectorAll<HTMLTableCellElement>(
    "td[data-calc],th[data-calc]",
  )) {
    const [fn, dir] = c.dataset.calc.split(" ");
    const row = c.parentElement as HTMLTableRowElement;
    const cells =
      dir === "left"
        ? Array.from(row.cells).slice(0, c.cellIndex)
        : Array.from(c.closest("table").rows)
            .slice(0, row.rowIndex)
            .map((r) => r.cells[c.cellIndex]);
    const nums = cells
      .map((el) => el?.textContent.trim().replaceAll(",", ""))
      .filter((v) => v && Number.isFinite(+v))
      .map(Number);
    const sum = nums.reduce((a, b) => a + b, 0);
    const v =
      fn === "Count"
        ? nums.length
        : fn === "Sum"
          ? sum
          : !nums.length
            ? "—"
            : fn === "Average"
              ? sum / nums.length
              : fn === "Min"
                ? Math.min(...nums)
                : Math.max(...nums);
    if (c.textContent !== String(v)) c.textContent = String(v);
  }
}
function apply(node, list, id) {
  const values = resolved(list, id);
  for (const k of props)
    if (k in values || node.dataset.namedStyle) node.style[k] = values[k] || "";
  delete node.dataset.styleOverrides;
  node.dataset.namedStyle = id;
}
export function NamedStyles({ data, update, range, el, notice, paragraph }) {
  const list = data.namedStyles || [];
  const [name, label] = useState(""),
    [parent, base] = useState(""),
    [kind, mode] = useState("paragraph");
  const [draft, setDraft] = useState<any>(null);
  function save(next) {
    try {
      for (const d of next) resolved(next, d.id);
      refreshLinks(el.current, list, next);
      update({ ...data, namedStyles: next, html: el.current.innerHTML });
      setDraft(null);
    } catch (err) {
      notice(err.message);
    }
  }
  function capture() {
    const r = range.current;
    const node = kind === "paragraph" ? paragraph() : r?.startContainer;
    const target = node?.nodeType === 1 ? node : node?.parentElement;
    if (!target || !el.current.contains(target))
      return notice("Select styled text first.");
    const values = {};
    const inherited = resolved(list, parent);
    for (const k of kind === "paragraph" ? props : runProps) {
      if (target.style[k] && target.style[k] !== inherited[k])
        values[k] = target.style[k];
    }
    const id =
      list.find((d) => d.name === name.trim() && d.kind === kind)?.id ||
      "Omega" + crypto.randomUUID().replaceAll("-", "");
    const next = [
      ...list.filter((d) => d.id !== id),
      { id, name: name.trim(), kind, parent, values },
    ];
    save(next);
  }
  function use(d) {
    const r = range.current;
    if (d.kind === "paragraph") {
      const p = paragraph();
      if (!p) return;
      apply(p, list, d.id);
    } else {
      if (
        !r ||
        r.collapsed ||
        !el.current.contains(r.commonAncestorContainer) ||
        r.cloneContents().querySelector("p,div,table,li,h1,h2,h3")
      )
        return notice("Select text inside a paragraph.");
      const span = document.createElement("span");
      span.append(r.extractContents());
      apply(span, list, d.id);
      r.insertNode(span);
    }
    update({ ...data, html: el.current.innerHTML });
  }
  return (
    <details>
      <summary>Linked styles</summary>
      <small>
        Capture direct formatting from the selection. Saving the same name
        updates linked text and derived styles.
      </small>
      <input
        aria-label="Linked style name"
        value={name}
        placeholder="Style name"
        maxLength={64}
        onChange={(e) => label(e.target.value)}
      />
      <select
        aria-label="Style kind"
        value={kind}
        onChange={(e) => {
          mode(e.target.value);
          base("");
        }}
      >
        <option value="paragraph">Paragraph</option>
        <option value="character">Character</option>
      </select>
      <label>
        Based on
        <select
          aria-label="Based on"
          value={parent}
          onChange={(e) => base(e.target.value)}
        >
          <option value="">None</option>
          {list
            .filter((d) => d.kind === kind)
            .map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
        </select>
      </label>
      <button disabled={!name.trim()} onClick={capture}>
        Save linked style
      </button>
      {list.length > 0 && (
        <label>
          Edit definition
          <select
            aria-label="Edit definition"
            value={draft?.id || ""}
            onChange={(e) =>
              setDraft(list.find((d) => d.id === e.target.value))
            }
          >
            <option value="">Choose style</option>
            {list.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} · {d.kind}
              </option>
            ))}
          </select>
        </label>
      )}
      {draft && (
        <fieldset>
          <legend>{draft.name}</legend>
          <label>
            Parent style
            <select
              aria-label="Parent style"
              value={draft.parent}
              onChange={(e) => setDraft({ ...draft, parent: e.target.value })}
            >
              <option value="">None</option>
              {list
                .filter((d) => d.kind === draft.kind && d.id !== draft.id)
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
            </select>
          </label>
          <small>Leave a value empty to inherit it.</small>
          {Object.entries({
            fontFamily: "Typeface",
            fontSize: "Size (pt)",
            color: "Text color",
            fontWeight: "Weight",
            fontStyle: "Slant",
            ...(draft.kind === "paragraph"
              ? {
                  textAlign: "Alignment",
                  breakBefore: "Page break before",
                  breakAfter: "Keep with next",
                  breakInside: "Keep together",
                  widows: "Widow and orphan control",
                }
              : {}),
          }).map(([k, title]) => {
            const options = {
              fontWeight: ["normal", "bold"],
              fontStyle: ["normal", "italic"],
              textAlign: ["left", "right", "center", "justify"],
              breakBefore: ["page", "auto"],
              breakAfter: ["avoid", "auto"],
              breakInside: ["avoid", "auto"],
              widows: ["2", "1"],
            }[k];
            function change(value) {
              const values = { ...draft.values };
              if (!value) delete values[k];
              else values[k] = k === "fontSize" ? value + "pt" : value;
              if (k === "widows") {
                if (value) values.orphans = value;
                else delete values.orphans;
              }
              setDraft({ ...draft, values });
            }
            const value = draft.values[k] || "";
            return (
              <label key={k}>
                {title}
                {options ? (
                  <select
                    aria-label={"Style " + title}
                    value={value}
                    onChange={(e) => change(e.target.value)}
                  >
                    <option value="">Inherit</option>
                    {options.map((v) => (
                      <option key={v} value={v}>
                        {k === "widows" ? (v === "2" ? "On" : "Off") : v}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    aria-label={"Style " + title}
                    type={k === "fontSize" ? "number" : "text"}
                    value={
                      k === "fontSize" && value
                        ? parseFloat(value) * (value.endsWith("px") ? 0.75 : 1)
                        : value
                    }
                    onChange={(e) => change(e.target.value)}
                  />
                )}
              </label>
            );
          })}
          <button
            onClick={() => {
              const v = draft.values;
              if (
                v.fontSize &&
                !(parseFloat(v.fontSize) >= 4 && parseFloat(v.fontSize) <= 300)
              )
                return notice("Choose 4 to 300 pt.");
              if (v.color && !/^(#[0-9a-f]{6}|rgb\([0-9, ]+\))$/i.test(v.color))
                return notice("Enter a six-digit hex color such as #1468A0.");
              save(list.map((d) => (d.id === draft.id ? draft : d)));
            }}
          >
            Update definition
          </button>
        </fieldset>
      )}
      {list.map((d) => (
        <button key={d.id} onClick={() => use(d)}>
          Apply {d.name} · {d.kind}
        </button>
      ))}
    </details>
  );
}
export function BlockReview({ data, revise }) {
  const original = parse(data.baseline),
    current = parse(data.html);
  if (original.children.length + current.children.length > 5000) return null;
  const changes = diffArrays(
    Array.from(original.children, (n) => n.outerHTML),
    Array.from(current.children, (n) => n.outerHTML),
    { timeout: 50 },
  );
  if (!changes) return null;
  let a = 0,
    b = 0;
  const blocks = [];
  for (let i = 0; i < changes.length; i++) {
    const diff = changes[i];
    if (!diff.removed && !diff.added) {
      a += diff.count;
      b += diff.count;
      continue;
    }
    const start = a,
      end = b;
    while (i < changes.length && (changes[i].removed || changes[i].added)) {
      if (changes[i].removed) a += changes[i].count;
      else b += changes[i].count;
      i++;
    }
    i--;
    blocks.push({ start, end, old: a - start, next: b - end });
  }
  function decide(block, accept) {
    const src = accept ? current : original,
      dst = accept ? original : current;
    const from = accept ? block.end : block.start,
      to = accept ? block.start : block.end;
    const items = Array.from(src.children).slice(
      from,
      from + (accept ? block.next : block.old),
    );
    for (let j = 0; j < (accept ? block.old : block.next); j++)
      dst.children[to].remove();
    const anchor = dst.children[to] || null;
    for (const item of items) dst.insertBefore(item.cloneNode(true), anchor);
    revise({ [accept ? "baseline" : "html"]: dst.innerHTML });
  }
  return blocks.length ? (
    <details>
      <summary>Compare blocks ({blocks.length})</summary>
      <small>
        Includes formatting changes, tables, inserted and deleted paragraphs.
      </small>
      {blocks.slice(0, 50).map((v, i) => (
        <div key={i} className="changeCard">
          <b>
            Block {v.end + 1} · {v.old} → {v.next}
          </b>
          {[
            [original, v.start, v.old],
            [current, v.end, v.next],
          ].map(([root, at, num]: any, i) => (
            <div key={i}>
              {i ? "After" : "Before"}
              <div
                style={{
                  maxHeight: 115,
                  overflow: "auto",
                  background: "white",
                  color: "#222",
                }}
                dangerouslySetInnerHTML={{
                  __html:
                    Array.from<HTMLElement>(root.children)
                      .slice(at, at + num)
                      .map((n) => n.outerHTML)
                      .join("") || "—",
                }}
              />
            </div>
          ))}
          <button onClick={() => decide(v, true)}>Accept block</button>
          <button onClick={() => decide(v, false)}>Reject block</button>
        </div>
      ))}
    </details>
  ) : null;
}
export async function originalCopy(file, data) {
  const { openFile } = await import("./files");
  const source = await openFile(file);
  if (source.type !== 0 || !file.name.toLowerCase().endsWith(".docx"))
    throw Error("Choose the original DOCX.");
  const before = parse(source.data.html),
    after = parse(data.html);
  if (before.innerHTML === after.innerHTML)
    return download("Copy " + file.name, file);
  await patchText(file, before, after);
}
