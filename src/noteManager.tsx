import React, { useState } from "react";
import { createPortal } from "react-dom";
import {
  ListOrdered,
  NotebookPen,
  ArrowDownToLine,
  ArrowUpFromLine,
} from "lucide-react";

export function numberNotes(root: HTMLElement) {
  for (const kind of ["note", "endnote"]) {
    root
      .querySelectorAll<HTMLElement>("sup[data-" + kind + "]")
      .forEach((n, i) => {
        const text = String(i + 1);
        if (n.textContent !== text) n.textContent = text;
        n.title = n.dataset[kind];
      });
  }
}
export function NoteManager({ el, range, cmd, sync, button, notice }) {
  const [kind, setKind] = useState(""),
    [selected, select] = useState<HTMLElement | null>(null),
    [text, enter] = useState("");
  const markers = () =>
    Array.from<HTMLElement>(
      el.current.querySelectorAll("sup[data-note],sup[data-endnote]"),
    );
  function show(n: HTMLElement | null) {
    select(n);
    setKind(n?.dataset.note != null ? "note" : "endnote");
    enter(n?.dataset.note ?? n?.dataset.endnote ?? "");
  }
  function jump(n: HTMLElement) {
    if (!n) return notice("No notes in this document");
    n.scrollIntoView({ block: "center" });
    const r = document.createRange();
    r.selectNode(n);
    range.current = r.cloneRange();
    el.current.focus();
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
    notice(n.title);
  }
  function step(forward) {
    const all = markers(),
      r = range.current;
    if (!r || !el.current.contains(r.commonAncestorContainer))
      return jump(forward ? all[0] : all.at(-1));
    if (!forward) all.reverse();
    jump(
      all.find(
        (n) =>
          !r.intersectsNode(n) && r.comparePoint(n, 0) === (forward ? 1 : -1),
      ) || all[0],
    );
  }
  function save() {
    if (!text.trim()) return;
    if (selected && !el.current.contains(selected))
      return notice("Choose the note again");
    const n = selected || document.createElement("sup");
    delete n.dataset.note;
    delete n.dataset.endnote;
    n.dataset[kind] = text.trim();
    n.title = text.trim();
    if (selected) {
      numberNotes(el.current);
      sync();
    } else {
      n.textContent = "1";
      range.current?.collapse(false);
      cmd("insertHTML", n.outerHTML + "&nbsp;");
    }
    setKind("");
  }
  return (
    <>
      <div className="wrGroup" aria-label="Note navigation">
        <div>
          {button(NotebookPen, "Insert endnote", () => show(null))}
          {button(ListOrdered, "Show notes", () => {
            const notes = markers();
            if (!notes.length) return notice("No notes in this document");
            show(
              notes.find((n) => range.current?.intersectsNode(n)) || notes[0],
            );
          })}
          {button(ArrowUpFromLine, "Previous note", () => step(false))}
          {button(ArrowDownToLine, "Next note", () => step(true))}
        </div>
        <small>Notes</small>
      </div>
      {kind &&
        createPortal(
          <div
            className="wxShade"
            onKeyDown={(e) => {
              if (e.key === "Escape") setKind("");
            }}
          >
            <section
              className="wxDialog"
              role="dialog"
              aria-label="Note editor"
            >
              <header>
                <h2>{selected ? "Edit notes" : "New note"}</h2>
                <button onClick={() => setKind("")}>Close</button>
              </header>
              {selected && (
                <select
                  aria-label="Document notes"
                  value={markers().indexOf(selected)}
                  onChange={(e) => show(markers()[+e.target.value])}
                >
                  {markers().map((n, i) => (
                    <option key={i} value={i}>
                      {n.dataset.note != null ? "Footnote" : "Endnote"}{" "}
                      {n.textContent} · {n.title.slice(0, 45)}
                    </option>
                  ))}
                </select>
              )}
              <select
                aria-label="Note type"
                value={kind}
                onChange={(e) => setKind(e.target.value)}
              >
                <option value="note">Footnote</option>
                <option value="endnote">Endnote</option>
              </select>
              <textarea
                autoFocus
                aria-label="Note text"
                rows={5}
                value={text}
                maxLength={10000}
                onChange={(e) => enter(e.target.value)}
              />
              <div className="row">
                <button
                  className="primary"
                  disabled={!text.trim()}
                  onClick={save}
                >
                  Save note
                </button>
                {selected && (
                  <>
                    <button
                      onClick={() => {
                        setKind("");
                        jump(selected);
                      }}
                    >
                      Go to note
                    </button>
                    <button
                      onClick={() => {
                        selected.remove();
                        sync();
                        setKind("");
                      }}
                    >
                      Delete note
                    </button>
                  </>
                )}
              </div>
            </section>
          </div>,
          document.body,
        )}
    </>
  );
}
