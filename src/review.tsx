import { numberNotes } from "./noteManager";
import {
  ArrowUp,
  ArrowDown,
  IndentIncrease,
  IndentDecrease,
} from "lucide-react";
import { BlockReview } from "./writerPlus";
import React, { useState } from "react";
import { diffWordsWithSpace } from "diff";
import { clean } from "./model";
export const scripts = [
  "Meetei Mayek",
  "Bengali",
  "Devanagari",
  "Gujarati",
  "Gurmukhi",
  "Tamil",
  "Telugu",
  "Kannada",
  "Malayalam",
  "Oriya",
].map((s) => "Noto Sans " + s);
export const fallbacks = scripts.map((s) => '"' + s + '"').join(",");
export function parse(html) {
  const el = document.createElement("div");
  el.innerHTML = clean(html);
  return el;
}
export function manuscript(d) {
  const el = parse(d.html);
  if (d.toc) {
    const toc = document.createElement("div");
    toc.dataset.contents = "1";
    const title = document.createElement("strong");
    title.textContent = "Contents";
    toc.append(title);
    el.querySelectorAll("h1,h2,h3").forEach((h, i) => {
      const link = document.createElement("p");
      link.textContent = h.textContent;
      link.style.marginLeft = (Number(h.tagName[1]) - 1) * 12 + "px";
      link.dataset.entry = String(i);
      h.setAttribute("data-heading-number", String(i));
      toc.append(link);
    });
    el.prepend(toc);
  }
  return el;
}
export function notes(el) {
  const list = document.createElement("div");
  list.className = "references";
  el.querySelectorAll("sup[data-note]").forEach((n, i) => {
    n.textContent = String(i + 1);
    const line = document.createElement("p");
    line.textContent = i + 1 + ". " + n.getAttribute("data-note");
    list.append(line);
  });
  el.querySelectorAll("sup[data-endnote]").forEach((n, i) => {
    if (!i) {
      const title = document.createElement("h3");
      title.textContent = "Endnotes";
      list.append(title);
    }
    const line = document.createElement("p");
    line.textContent = i + 1 + ". " + n.dataset.endnote;
    list.append(line);
  });
  return list;
}
const spelling = new Map();
const languages = {
  en: () =>
    Promise.all([
      import("../node_modules/dictionary-en/index.aff?raw"),
      import("../node_modules/dictionary-en/index.dic?raw"),
    ]),
  es: () =>
    Promise.all([
      import("../node_modules/dictionary-es/index.aff?raw"),
      import("../node_modules/dictionary-es/index.dic?raw"),
    ]),
  fr: () =>
    Promise.all([
      import("../node_modules/dictionary-fr/index.aff?raw"),
      import("../node_modules/dictionary-fr/index.dic?raw"),
    ]),
};
export function Review({ data, update, cmd, el, notice, range }) {
  const [note, enter] = useState(""),
    [wrong, setWrong] = useState<any[]>([]),
    [checked, mark] = useState(false);
  const revise = (o) => update({ ...data, ...o });
  const root = parse(data.html),
    headings = Array.from(root.querySelectorAll("h1,h2,h3,h4,h5,h6"));
  function organize(i, action) {
    const selected = headings[i];
    if (selected.parentElement !== root)
      return notice("Use a heading outside nested content");
    const level = Number(selected.tagName[1]);
    const siblings = headings.filter(
      (n) => n.parentElement === root && Number(n.tagName[1]) <= level,
    );
    const pos = siblings.indexOf(selected),
      next = siblings[pos + 1];
    const nodes = [];
    for (let n = selected; n && n !== next; n = n.nextSibling as Element)
      nodes.push(n);
    if (action === "up" || action === "down") {
      const peer = action === "up" ? siblings[pos - 1] : next;
      if (!peer || peer.tagName !== selected.tagName)
        return notice("No adjacent heading at this level");
      const before = action === "up" ? peer : siblings[pos + 2] || null;
      for (const n of nodes) root.insertBefore(n, before);
    } else {
      const delta = action === "promote" ? -1 : 1;
      const group = nodes.filter((n) => /^H[1-6]$/.test(n.nodeName));
      if (
        group.some(
          (n) => +n.nodeName[1] + delta < 1 || +n.nodeName[1] + delta > 6,
        )
      )
        return notice("Heading levels must stay between 1 and 6");
      for (const n of group) {
        const h = document.createElement("h" + (+n.nodeName[1] + delta));
        for (const a of n.attributes) h.setAttribute(a.name, a.value);
        h.append(...n.childNodes);
        n.replaceWith(h);
      }
    }
    numberNotes(root);
    range.current = null;
    revise({ html: root.innerHTML });
  }
  const changes =
    data.baseline != null
      ? diffWordsWithSpace(parse(data.baseline).textContent, root.textContent, {
          maxEditLength: 5000,
        })
      : null;
  async function spell() {
    try {
      const lang = ["es", "fr"].includes(data.proofLanguage)
        ? data.proofLanguage
        : "en";
      if (!spelling.has(lang)) {
        const [m, [a, b]] = await Promise.all([
          import("nspell"),
          languages[lang](),
        ]);
        spelling.set(lang, m.default(a.default, b.default));
      }
      const engine = spelling.get(lang);
      root
        .querySelectorAll("p,div,h1,h2,h3,h4,h5,h6,li,td,br")
        .forEach((n) => n.after(" "));
      const words = Array.from(
        new Set<string>(
          root.textContent.match(
            /\p{Script=Latin}[\p{Script=Latin}\p{M}]*(?:'[\p{Script=Latin}\p{M}]+)?/gu,
          ) ?? [],
        ),
      ).filter(
        (v) =>
          v.length > 1 &&
          !(data.dictionary || []).includes(v) &&
          !engine.correct(v),
      );
      setWrong(
        words
          .slice(0, 16)
          .map((word) => ({ word, options: engine.suggest(word).slice(0, 3) })),
      );
      mark(true);
    } catch (e) {
      notice(String(e));
    }
  }
  function replace(a, b) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      node.nodeValue = node.nodeValue.replace(
        new RegExp("(?<![\\p{L}\\p{M}])" + a + "(?![\\p{L}\\p{M}])", "gu"),
        b,
      );
    }
    revise({ html: root.innerHTML });
    setWrong(wrong.filter((w) => w.word !== a));
  }
  return (
    <aside className="panel review">
      <h3>Review</h3>
      <Threads {...{ data, el, root, range, cmd, revise, notice }} />
      {data.baseline == null ? (
        <button
          className="chosen"
          onClick={() => revise({ baseline: data.html })}
        >
          Track changes
        </button>
      ) : (
        <>
          <small>Changes since tracking began</small>
          <BlockReview {...{ data, revise }} />
          <Changes {...{ changes, data, revise }} />
          <div className="revision">
            {changes
              ? changes.map((t, i) =>
                  t.added ? (
                    <ins key={i}>{t.value}</ins>
                  ) : t.removed ? (
                    <del key={i}>{t.value}</del>
                  ) : (
                    <span key={i}>{t.value}</span>
                  ),
                )
              : "Large revision. Compare in smaller sections."}
          </div>
          <div className="row">
            <button onClick={() => revise({ baseline: null })}>
              Accept all
            </button>
            <button
              onClick={() => revise({ html: data.baseline, baseline: null })}
            >
              Reject all
            </button>
          </div>
        </>
      )}
      <label>
        Proofing language
        <select
          value={data.proofLanguage || "en"}
          onChange={(e) => {
            setWrong([]);
            mark(false);
            revise({ proofLanguage: e.target.value });
          }}
        >
          <option value="en">English</option>
          <option value="es">Spanish</option>
          <option value="fr">French</option>
        </select>
      </label>
      <button className="chosen" onClick={spell}>
        Check {{ es: "Spanish", fr: "French" }[data.proofLanguage] || "English"}{" "}
        spelling
      </button>
      {checked && !wrong.length && <small>No more suggestions</small>}
      {wrong.map((w) => (
        <div key={w.word}>
          <b>{w.word}</b>
          <button
            onClick={() => {
              revise({ dictionary: [...(data.dictionary || []), w.word] });
              setWrong(wrong.filter((a) => a.word !== w.word));
            }}
          >
            Remember word
          </button>
          {w.options.map((v) => (
            <button key={v} onClick={() => replace(w.word, v)}>
              {v}
            </button>
          ))}
        </div>
      ))}
      <details>
        <summary>Proofreading & comparison</summary>
        <button
          onClick={() => {
            const paragraphs = Array.from(
              root.querySelectorAll("p,h1,h2,h3,li"),
            )
              .map((n) => n.textContent)
              .join("\n");
            const repeated = paragraphs.match(/\b([a-z]+) +\1\b/gi) || [];
            const spaces = paragraphs.match(/[a-z] {2,}[a-z]/gi) || [];
            notice(
              repeated.length +
                " repeated words · " +
                spaces.length +
                " double spaces" +
                (repeated.length
                  ? " · " + repeated.slice(0, 3).join(", ")
                  : ""),
            );
          }}
        >
          Check repeated words
        </button>
        <label className="pick">
          Compare with file
          <input
            type="file"
            accept=".docx,.txt,.odt,.rtf,.doc"
            disabled={data.baseline != null}
            onChange={async (e) => {
              const f = e.currentTarget.files[0];
              if (!f) return;
              try {
                const p = await (await import("./files")).openFile(f);
                if (p.type !== 0) throw Error("Choose a document");
                revise({ baseline: p.data.html });
              } catch (err) {
                notice(String(err));
              }
            }}
          />
        </label>
        <small>
          Compare the current text against another file. Reject all restores
          that file’s content.
        </small>
      </details>
      <h3>References</h3>
      <label>
        Auto contents
        <input
          type="checkbox"
          checked={!!data.toc}
          onChange={(e) => revise({ toc: e.target.checked })}
        />
      </label>
      <textarea
        placeholder="Footnote or source"
        value={note}
        onChange={(e) => enter(e.target.value)}
      />
      <button
        disabled={!note.trim()}
        onClick={() => {
          const n = document.createElement("sup");
          n.dataset.note = note;
          n.title = note;
          n.textContent = String(
            root.querySelectorAll("sup[data-note]").length + 1,
          );
          cmd("insertHTML", n.outerHTML + "&nbsp;");
          enter("");
        }}
      >
        Insert footnote
      </button>
      <div
        className="references"
        dangerouslySetInnerHTML={{ __html: notes(root).innerHTML }}
      />
      <h3>Outline</h3>
      <small>
        Move a heading with its text and subheadings, or change the level of the
        whole group.
      </small>
      {headings.map((h, i) => (
        <div key={i} className="outlineGroup">
          <button
            style={{ paddingLeft: 8 + (+h.tagName[1] - 1) * 10 }}
            onClick={() =>
              el.current
                .querySelectorAll("h1,h2,h3,h4,h5,h6")
                [i]?.scrollIntoView({ block: "center" })
            }
          >
            {h.textContent || "Untitled heading"}
          </button>
          {h.parentElement === root && (
            <div className="row">
              {[
                ["up", ArrowUp],
                ["down", ArrowDown],
                ["promote", IndentDecrease],
                ["demote", IndentIncrease],
              ].map(([action, Icon]: any) => (
                <button
                  title={action + " · " + h.textContent}
                  key={action}
                  onClick={() => organize(i, action)}
                >
                  <Icon />
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
    </aside>
  );
}
function editText(html, start, length, text) {
  const root = parse(html),
    tree = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n,
    offset = 0,
    inserted = false;
  while ((n = tree.nextNode())) {
    const end = offset + n.length;
    if (start <= end && start + length >= offset) {
      const from = Math.max(0, start - offset),
        to = Math.min(n.length, start + length - offset);
      n.data =
        n.data.slice(0, from) + (inserted ? "" : text) + n.data.slice(to);
      inserted = true;
    }
    offset = end;
  }
  if (!inserted) root.append(text);
  return root.innerHTML;
}
function Changes({ changes, data, revise }) {
  const [at, go] = useState(0);
  let before = 0,
    after = 0,
    list = [];
  for (const delta of changes || []) {
    if (delta.added || delta.removed) list.push({ ...delta, before, after });
    if (!delta.added) before += delta.value.length;
    if (!delta.removed) after += delta.value.length;
  }
  if (!list.length) return null;
  const i = Math.min(list.length - 1, at),
    item = list[i];
  function decide(accept) {
    const source = accept ? "baseline" : "html",
      insert = accept ? item.added : item.removed;
    revise({
      [source]: editText(
        data[source],
        accept ? item.before : item.after,
        insert ? 0 : item.value.length,
        insert ? item.value : "",
      ),
    });
    go(Math.min(i, Math.max(0, list.length - 2)));
  }
  return (
    <section className="changeCard">
      <small>
        {i + 1} / {list.length} · {item.added ? "Inserted" : "Deleted"}
      </small>
      <p>{item.value}</p>
      <div className="row">
        <button disabled={!i} onClick={() => go(i - 1)}>
          ‹
        </button>
        <button onClick={() => decide(true)}>Accept</button>
        <button onClick={() => decide(false)}>Reject</button>
        <button disabled={i + 1 >= list.length} onClick={() => go(i + 1)}>
          ›
        </button>
      </div>
    </section>
  );
}
function Threads({ root, range, el, cmd, revise, notice, data }) {
  const [message, set] = useState(""),
    [reply, pick] = useState(-1),
    [author, by] = useState("Editor");
  const nodes = Array.from<HTMLElement>(
    root.querySelectorAll("span[data-comment]"),
  );
  function change(i, patch) {
    const n = nodes[i];
    if (!patch) n.replaceWith(...Array.from(n.childNodes));
    else n.dataset.comment = JSON.stringify({ ...thread(n), ...patch });
    revise({ html: root.innerHTML });
    pick(-1);
  }
  function add() {
    const entry = { author: author.trim() || "Editor", text: message.trim() };
    if (reply >= 0 && nodes[reply])
      change(reply, { posts: [...thread(nodes[reply]).posts, entry] });
    else {
      const r = range.current;
      if (!r || r.collapsed || !el.current.contains(r.commonAncestorContainer))
        return notice("Select text for the comment");
      const part = r.cloneContents();
      if (
        part.querySelector("p,div,table,li,h1,h2,h3,[data-comment]") ||
        r.startContainer.parentElement.closest("[data-comment]")
      )
        return notice("Select unannotated text in one paragraph");
      const span = document.createElement("span");
      span.dataset.comment = JSON.stringify({ posts: [entry] });
      span.append(part);
      r.deleteContents();
      r.insertNode(span);
      revise({ html: el.current.innerHTML });
    }
    set("");
  }
  return (
    <details>
      <summary>Comments ({nodes.length})</summary>
      <input
        aria-label="Reviewer name"
        value={author}
        onChange={(e) => by(e.target.value)}
      />
      <textarea
        placeholder="Write a comment"
        value={message}
        onChange={(e) => set(e.target.value)}
      />
      <button disabled={!message.trim()} onClick={add}>
        {reply < 0 ? "Add comment" : "Post reply"}
      </button>
      {reply >= 0 && <button onClick={() => pick(-1)}>Cancel reply</button>}
      {nodes.map((node, i) => {
        const t = thread(node);
        return (
          <section key={i} className="changeCard">
            <button
              onClick={() =>
                el.current
                  .querySelectorAll("[data-comment]")
                  [i]?.scrollIntoView({ block: "center" })
              }
            >
              {node.textContent.slice(0, 26)}
            </button>
            {t.posts.map((p, j) => (
              <p key={j}>
                <b>{p.author}</b> {p.text}
              </p>
            ))}
            <div className="row">
              <button onClick={() => pick(i)}>Reply</button>
              <button onClick={() => change(i, { resolved: !t.resolved })}>
                {t.resolved ? "Reopen" : "Resolve"}
              </button>
              <button onClick={() => change(i, null)}>Delete</button>
            </div>
          </section>
        );
      })}
    </details>
  );
}
export function thread(node) {
  try {
    const t = JSON.parse(node.dataset.comment);
    if (
      Array.isArray(t.posts) &&
      t.posts.length &&
      t.posts.every(
        (p) => typeof p.text === "string" && typeof p.author === "string",
      )
    )
      return t;
  } catch {}
  return {
    posts: [{ author: "Editor", text: String(node.dataset.comment || "") }],
  };
}
