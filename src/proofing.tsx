import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { SpellCheck, X } from "lucide-react";
import { dictionary } from "./spelling";
import { parse } from "./review";
import { column, rowNum } from "./coordinates";
import "./proofing.css";
type Edit = { at: number; word: string; to: string };
type Passage = {
  label: string;
  text: string;
  edits: Edit[];
  save: (text: string, edits: Edit[]) => void;
};
type Session = { passages: Passage[]; commit: () => void };
type Issue = { passage: Passage; at: number; word: string };
const latin =
  /\p{Script=Latin}[\p{Script=Latin}\p{M}]*(?:['’][\p{Script=Latin}\p{M}]+)*/gu;
function session(mode, data, update, editable): Session {
  const passages: Passage[] = [];
  function add(label, text, save) {
    if (typeof text === "string" && text.trim())
      passages.push({ label, text, edits: [], save });
  }
  if (mode === "Sheets") {
    const cells = { ...data.cells };
    const ids = Object.keys(cells).filter(
      (k) =>
        typeof cells[k] === "string" &&
        !cells[k].startsWith("=") &&
        editable(k),
    );
    ids.sort((a, b) => rowNum(a) - rowNum(b) || column(a) - column(b));
    for (const id of ids)
      add(data.name + " · " + id, cells[id], (v) => (cells[id] = v));
    return { passages, commit: () => update({ cells }) };
  }
  if (mode === "Slides") {
    const slides = data.map((s, i) => {
      const slide = {
        ...s,
        items: s.items.map((it, j) => {
          const copy = { ...it };
          add(
            "Slide " + (i + 1) + " · Object " + (j + 1),
            it.text,
            (v) => (copy.text = v),
          );
          return copy;
        }),
      };
      add(
        "Slide " + (i + 1) + " · Speaker notes",
        s.notes,
        (v) => (slide.notes = v),
      );
      return slide;
    });
    return { passages, commit: () => update(slides) };
  }
  const root = parse(data.html);
  // Keep offsets across inline formatting. Apply right to left to preserve
  // each earlier position and leave links and formatting elements intact.
  let runs: { node: Text; start: number; end: number }[] = [],
    text = "";
  function flush() {
    const group = runs;
    add("Document · Passage " + (passages.length + 1), text, (_, edits) => {
      for (const e of edits) {
        const end = e.at + e.word.length;
        for (const r of group) {
          if (r.start >= end) break;
          if (r.end <= e.at) continue;
          const a = Math.max(e.at, r.start),
            b = Math.min(end, r.end);
          r.node.replaceData(
            a - r.start,
            b - a,
            e.to.slice(a - e.at, b === end ? undefined : b - e.at),
          );
        }
      }
    });
    runs = [];
    text = "";
  }
  function visit(n: Node) {
    if (n instanceof Text) {
      if (n.length) {
        runs.push({ node: n, start: text.length, end: text.length + n.length });
        text += n.data;
      }
      return;
    }
    if (!(n instanceof Element)) return;
    if (
      n.matches(
        'del,script,style,svg,math,br,img,[contenteditable="false"],[data-field],[data-endnote]',
      )
    ) {
      flush();
      return;
    }
    const block = n.matches(
      "p,div,li,h1,h2,h3,h4,h5,h6,td,th,section,blockquote,pre",
    );
    if (block) flush();
    n.childNodes.forEach(visit);
    if (block) flush();
  }
  visit(root);
  flush();
  return { passages, commit: () => update({ ...data, html: root.innerHTML }) };
}
function apply(job: Session) {
  for (const line of job.passages) {
    if (!line.edits.length) continue;
    const edits = line.edits.sort((a, b) => b.at - a.at);
    let output = "",
      end = line.text.length;
    for (const e of edits) {
      output = e.to + line.text.slice(e.at + e.word.length, end) + output;
      end = e.at;
    }
    line.save(line.text.slice(0, end) + output, edits);
  }
  job.commit();
}
export function Proofing(props) {
  return createPortal(<Dialog {...props} />, document.body);
}
function Dialog({ mode, data, update, editable, close }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [lang, language] = useState(
    ["es", "fr"].includes(data.proofLanguage) ? data.proofLanguage : "en",
  );
  const [job] = useState(() => session(mode, data, update, editable));
  const [status, set] = useState("ready"),
    [suggestions, options] = useState<string[]>([]),
    [replacement, type] = useState(""),
    [count, total] = useState(0),
    [current, show] = useState<Issue | null>(null);
  const original = useRef(data);
  const stale = original.current !== data;
  const active = useRef(true);
  const pendingCount = useRef(0);
  const [preview, expand] = useState(false);
  const [page, turn] = useState(0);
  function queue(passage: Passage, edit: Edit) {
    passage.edits.push(edit);
    pendingCount.current++;
  }
  function proposed() {
    let start = page * 10;
    const rows = [];
    for (const passage of job.passages) {
      if (start >= passage.edits.length) {
        start -= passage.edits.length;
        continue;
      }
      for (let i = start; i < passage.edits.length; i++) {
        const edit = passage.edits[i];
        rows.push(
          <li key={rows.length}>
            <span>
              <small>{passage.label}</small>
              {edit.word} → <b>{edit.to}</b>
            </span>
            <button
              onClick={() => {
                passage.edits.splice(i, 1);
                total(--pendingCount.current);
                if (count - 1 <= page * 10) turn(Math.max(0, page - 1));
              }}
            >
              Remove
            </button>
          </li>,
        );
        if (rows.length === 10) return rows;
      }
      start = 0;
    }
    return rows;
  }

  const reader = useRef<AsyncGenerator<Issue>>(null);
  const skip = useRef(new Set<string>()),
    changes = useRef(new Map<string, string>());
  useEffect(() => {
    active.current = true;
    dialog.current.showModal();
    return () => {
      active.current = false;
      dialog.current?.close();
    };
  }, []);
  async function* scan(engine) {
    const checked = new Set<string>(
      mode === "Writer" && Array.isArray(data.dictionary)
        ? data.dictionary
        : [],
    );
    let n = 0;
    for (const passage of job.passages) {
      for (const match of passage.text.matchAll(latin)) {
        if (++n % 1000 === 0) {
          await new Promise((r) => setTimeout(r, 0));
          if (!active.current) return;
        }
        const word = match[0];
        if (
          word.length < 2 ||
          word.length > 80 ||
          checked.has(word) ||
          skip.current.has(word)
        )
          continue;
        const at = match.index;
        if (changes.current.has(word)) {
          queue(passage, { at, word, to: changes.current.get(word) });
          continue;
        }
        if (engine.correct(word.replaceAll("’", "'"))) {
          checked.add(word);
          continue;
        }
        yield { passage, at, word };
      }
    }
  }
  async function next(action = "start") {
    expand(false);
    set("busy");
    try {
      const engine = await dictionary(lang);
      if (!active.current) return;
      if (!reader.current) reader.current = scan(engine);
      if (current) {
        const { word, passage, at } = current;
        if (action === "skipAll") skip.current.add(word);
        if (action === "change" || action === "all") {
          queue(passage, { at, word, to: replacement });
          if (action === "all") changes.current.set(word, replacement);
        }
      }
      const pending = await reader.current.next();
      if (!active.current) return;
      total(pendingCount.current);
      if (pending.done) {
        show(null);
        set("done");
        return;
      }
      const issue = pending.value as Issue;
      const guesses =
        issue.word.length <= 30 ? engine.suggest(issue.word).slice(0, 5) : [];
      options(guesses);
      type(guesses[0] || issue.word);
      show(issue);
      set("issue");
    } catch {
      set("error");
    }
  }
  const ok =
    /^\p{Script=Latin}[\p{Script=Latin}\p{M}'’-]{0,79}$/u.test(replacement) &&
    replacement !== current?.word;
  return (
    <dialog
      className="dialog proofDialog"
      aria-label="Spelling review"
      ref={dialog}
      onCancel={close}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <header>
        <SpellCheck />
        <h2>Spelling</h2>
        <button aria-label="Close spelling" onClick={close}>
          <X />
        </button>
      </header>
      <p>
        {mode === "Writer"
          ? "Document text, headings and tables"
          : mode === "Slides"
            ? "All slides and speaker notes"
            : "Editable text on this sheet. Formulas, locked cells, table headings and validated entries are skipped."}
      </p>
      {status === "ready" && (
        <label>
          Dictionary
          <select value={lang} onChange={(e) => language(e.target.value)}>
            <option value="en">English</option>
            <option value="es">Spanish</option>
            <option value="fr">French</option>
          </select>
        </label>
      )}
      <div aria-live="polite">
        {status === "busy" && <p>Checking spelling…</p>}
        {status === "error" && (
          <p role="alert">
            Spelling check interrupted. Cancel and reopen to try again.
          </p>
        )}
        {status === "done" && (
          <p>
            {job.passages.length
              ? "Review complete"
              : "No editable text to check"}
          </p>
        )}
        {status === "issue" && current && (
          <>
            <strong>{current.passage.label}</strong>
            <blockquote>
              {current.at > 70 ? "…" : ""}
              {current.passage.text.slice(
                Math.max(0, current.at - 70),
                current.at,
              )}
              <mark>{current.word}</mark>
              {current.passage.text.slice(
                current.at + current.word.length,
                current.at + current.word.length + 70,
              )}
              {current.passage.text.length >
              current.at + current.word.length + 70
                ? "…"
                : ""}
            </blockquote>
            <label>
              Replace with
              <input
                maxLength={80}
                value={replacement}
                onChange={(e) => type(e.target.value)}
              />
            </label>
            <section className="proofChoices" aria-label="Suggestions">
              {suggestions.map((v) => (
                <button
                  key={v}
                  aria-pressed={replacement === v}
                  onClick={() => type(v)}
                >
                  {v}
                </button>
              ))}
            </section>
            <section>
              <button onClick={() => next("skip")}>Ignore once</button>
              <button onClick={() => next("skipAll")}>Ignore all</button>
              <button disabled={!ok} onClick={() => next("change")}>
                Change
              </button>
              <button disabled={!ok} onClick={() => next("all")}>
                Change all remaining
              </button>
            </section>
          </>
        )}
      </div>
      {stale && (
        <p role="alert">
          The project changed. Reopen spelling to check the latest text.
        </p>
      )}
      {preview && count > 0 && (
        <div className="proofList">
          <ul>{proposed()}</ul>
          {count > 10 && (
            <section>
              <button disabled={!page} onClick={() => turn(page - 1)}>
                Previous
              </button>
              {page + 1} / {Math.ceil(count / 10)}
              <button
                disabled={(page + 1) * 10 >= count}
                onClick={() => turn(page + 1)}
              >
                Next
              </button>
            </section>
          )}
        </div>
      )}
      <footer>
        <span>
          {count > 0 ? (
            <button
              aria-expanded={preview}
              disabled={status === "busy"}
              onClick={() => {
                turn(0);
                expand(!preview);
              }}
            >
              {count} pending
            </button>
          ) : (
            "0 pending"
          )}
        </span>
        <button onClick={close}>
          {status === "done" && !count ? "Close" : "Cancel"}
        </button>
        {status === "ready" ? (
          <button className="chosen" onClick={() => next()}>
            Start checking
          </button>
        ) : (
          <button
            className="chosen"
            disabled={
              stale || !count || status === "busy" || status === "error"
            }
            onClick={() => {
              apply(job);
              close();
            }}
          >
            Apply changes
          </button>
        )}
      </footer>
    </dialog>
  );
}
