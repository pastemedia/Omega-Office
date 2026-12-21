import { entries, kinds, refreshLists, renderList } from "./referenceLists";
import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  Paintbrush,
  CaseSensitive,
  Pilcrow,
  ArrowDownAZ,
  Square,
  Palette,
  Stamp,
  FileText,
  Signature,
  Shapes,
  Type,
  Box,
  BookOpen,
  Columns2,
  Grid3X3,
  Monitor,
  AlignLeft,
  Hash,
  Volume2,
  BookMarked,
  ListOrdered,
  Library,
  FileStack,
  Mail,
  Tags,
  Info,
  TextCursorInput,
  TextQuote,
  LetterText,
  ChartColumn,
  ClipboardList,
  X,
  PanelTop,
  Text,
  BookA,
} from "lucide-react";

function escape(value: string) {
  const span = document.createElement("span");
  span.textContent = value;
  return span.innerHTML;
}
const lines = (s: string) => escape(s).replaceAll("\n", "<br>");
const modes = ["Print", "Read", "Web", "Draft"];
const styles = ["APA", "MLA", "Chicago"];
function citation(s, style, full = false) {
  const { author, year, title, publisher } = s;
  if (!full)
    return style === "APA"
      ? "(" + author + ", " + year + ")"
      : style === "MLA"
        ? "(" + author + ")"
        : "(" + author + " " + year + ")";
  if (style === "APA")
    return author + ". (" + year + "). " + title + ". " + publisher + ".";
  if (style === "MLA")
    return author + ". " + title + ". " + publisher + ", " + year + ".";
  return author + ". " + year + ". " + title + ". " + publisher + ".";
}
const sourceBlank = { author: "", year: "", title: "", publisher: "" };
export function WriterExtras(props) {
  const {
    tab,
    el,
    cmd,
    range,
    data,
    update,
    notice,
    sync,
    button,
    view,
    setView,
    grid,
    setGrid,
    marks,
    setMarks,
    split,
    setSplit,
    name,
  } = props;
  const [dialog, open] = useState(""),
    [text, write] = useState(""),
    [other, second] = useState(""),
    [source, edit] = useState(sourceBlank),
    [painting, paint] = useState(false),
    [speaking, speak] = useState(false);
  const brush = useRef(null),
    speech = useRef(null);
  const parts = data.parts || [],
    sources = (data.sources || []).map((s, i) => ({
      ...s,
      tag: s.tag || "Book" + i,
    })),
    style = data.citationStyle || "APA";
  const patch = (o) => update({ ...data, ...o });
  const selection = () =>
    range.current && el.current.contains(range.current.commonAncestorContainer)
      ? range.current
      : null;
  function ask(title, value = "", extra = "") {
    write(value);
    second(extra);
    if (title === "Manage sources") {
      setEditing(-1);
      edit(sourceBlank);
    }
    open(title);
  }
  function close() {
    open("");
  }
  useEffect(() => {
    close();
  }, [tab]);
  useEffect(() => {
    if (!dialog) return;
    const key = (e) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [dialog]);
  useEffect(
    () => () => {
      if (speech.current) window.speechSynthesis?.cancel();
    },
    [],
  );
  function insert(html) {
    cmd("insertHTML", html);
    close();
  }
  function transform(fn) {
    const r = selection();
    if (!r || r.collapsed) return notice("Select text in the document first");
    const walker = document.createTreeWalker(el.current, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    while (walker.nextNode())
      if (
        r.intersectsNode(walker.currentNode) &&
        !walker.currentNode.parentElement.closest(
          "sup[data-note],sup[data-endnote],[contenteditable=false]",
        )
      )
        nodes.push(walker.currentNode as Text);
    for (const n of nodes.reverse()) {
      const start = n === r.startContainer ? r.startOffset : 0,
        end = n === r.endContainer ? r.endOffset : n.length;
      if (start >= end) continue;
      const leaf = end < n.length ? (n.splitText(end), n) : n;
      fn(start ? leaf.splitText(start) : leaf);
    }
    sync();
    close();
  }
  function applyStyle(style) {
    transform((n) => {
      const span = document.createElement("span");
      Object.assign(span.style, style);
      n.replaceWith(span);
      span.append(n);
    });
  }
  function paragraphChange(values) {
    const r = selection();
    if (!r) return notice("Click in a paragraph first");
    const blocks = Array.from<HTMLElement>(
      el.current.querySelectorAll("p,h1,h2,h3,h4,h5,h6,blockquote,li,pre"),
    ).filter((p) => r.intersectsNode(p));
    if (!blocks.length) return notice("Choose a paragraph");
    for (const n of blocks) Object.assign(n.style, values);
    sync();
    close();
  }
  function dropCap() {
    const r = selection(),
      n = r?.startContainer;
    const p = (n?.nodeType === 1 ? n : n?.parentElement)?.closest(
      "p,blockquote,pre",
    );
    if (!p) return notice("Click in a body paragraph first");
    const existing = p.querySelector("[data-drop-cap]");
    if (existing) existing.replaceWith(...existing.childNodes);
    else {
      const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      let leaf;
      while ((leaf = walker.nextNode()) && !leaf.data.trim()) {}
      if (!leaf) return notice("Select a nonempty paragraph");
      const first = leaf.data.search(/\S/);
      const letter = leaf.splitText(first);
      letter.splitText(String.fromCodePoint(letter.data.codePointAt(0)).length);
      const span = document.createElement("span");
      span.dataset.dropCap = "true";
      span.style.cssText =
        "float:left;font-size:38pt;line-height:1;margin-right:6px";
      letter.replaceWith(span);
      span.append(letter);
    }
    sync();
  }
  function shape(kind) {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 180;
    const c = canvas.getContext("2d");
    c.fillStyle = "#2478c8";
    c.beginPath();
    if (kind === "Oval") c.ellipse(160, 90, 150, 80, 0, 0, Math.PI * 2);
    if (kind === "Rectangle") c.roundRect(10, 10, 300, 160, 18);
    if (kind === "Arrow") {
      for (const [x, y] of [
        [10, 60],
        [205, 60],
        [205, 10],
        [310, 90],
        [205, 170],
        [205, 120],
        [10, 120],
      ])
        c.lineTo(x, y);
    }
    if (kind === "Diamond") {
      for (const [x, y] of [
        [160, 5],
        [310, 90],
        [160, 175],
        [10, 90],
      ])
        c.lineTo(x, y);
    }
    c.closePath();
    c.fill();
    insert(
      '<img alt="' + kind + '" width="220" src="' + canvas.toDataURL() + '">',
    );
  }
  function painter() {
    if (painting) {
      paint(false);
      return applyStyle(brush.current);
    }
    const n = selection()?.startContainer;
    if (!n) return notice("Click in the text whose format you want to copy");
    const css = getComputedStyle(n.nodeType === 1 ? n : n.parentElement);
    brush.current = Object.fromEntries(
      [
        "fontFamily",
        "fontSize",
        "fontWeight",
        "fontStyle",
        "textDecorationLine",
        "color",
        "backgroundColor",
        "letterSpacing",
      ].map((k) => [k, css[k]]),
    );
    paint(true);
    notice("Select the destination text and click Format Painter again");
  }
  function sort() {
    const r = selection();
    const blocks = Array.from<HTMLElement>(el.current.children).filter((n) =>
      r?.intersectsNode(n),
    );
    if (
      blocks.length < 2 ||
      blocks.some((n) => !/^P$|^H[1-6]$/.test(n.tagName))
    )
      return notice("Select two or more adjacent paragraphs or headings");
    const next = blocks.at(-1).nextSibling;
    blocks.sort((a, b) =>
      a.textContent.localeCompare(b.textContent, undefined, {
        numeric: true,
        sensitivity: "base",
      }),
    );
    for (const block of blocks) el.current.insertBefore(block, next);
    sync();
  }
  function aloud() {
    const engine = window.speechSynthesis;
    if (!engine) return notice("Speech is unavailable on this device");
    if (speaking) {
      engine.cancel();
      speak(false);
      speech.current = null;
      return;
    }
    const voices = engine.getVoices().filter((v) => v.localService);
    const voice =
      voices.find(
        (v) => v.lang.split("-")[0] === (data.lang || "en").split("-")[0],
      ) || voices[0];
    if (!voice)
      return notice(
        "No local voice available. Check Windows speech settings and try again.",
      );
    const queue =
      (selection()?.toString() || el.current.innerText).match(
        /[\s\S]{1,180}(?:\s|$)|[\s\S]{1,180}/g,
      ) || [];
    function next() {
      if (!queue.length) {
        speak(false);
        speech.current = null;
        return;
      }
      const utterance = new SpeechSynthesisUtterance(queue.shift());
      speech.current = utterance;
      utterance.voice = voice;
      utterance.onend = () => {
        if (speech.current === utterance) next();
      };
      utterance.onerror = () => {
        if (speech.current === utterance) {
          speech.current = null;
          speak(false);
          notice("Could not play local speech");
        }
      };
      engine.speak(utterance);
    }
    speak(true);
    next();
  }
  const extra = (label, items) => (
    <div className="wrGroup" role="group" aria-label={label}>
      <div>
        {items.map(([i, title, act, on]) => button(i, title, act, false, on))}
      </div>
      <small>{label}</small>
    </div>
  );
  const popup = (i, title, initial = "") => [
    i,
    title,
    () => ask(title, initial),
  ];
  const active = el.current;
  const list = () => entries(active, kinds[dialog]).map(([, title]) => title);
  const [editing, setEditing] = useState(-1);
  const books = (items, format) =>
    [...items]
      .sort((a, b) => a.author.localeCompare(b.author))
      .map((s) => citation(s, format, true));
  function refresh(items = sources, format = style) {
    const byTag = new Map(items.map((s) => [s.tag, s]));
    for (const n of active.querySelectorAll("[data-cite]")) {
      const source = byTag.get(n.dataset.cite);
      if (source) n.textContent = citation(source, format);
    }
    refreshLists(active, books(items, format));
    patch({ sources: items, citationStyle: format, html: active.innerHTML });
  }
  function generate(title) {
    const nodes = renderList(active, title, books(sources, style));
    let block = selection()?.endContainer;
    while (block && block !== active && block.parentNode !== active)
      block = block.parentNode;
    if (block && block !== active) block.after(...nodes);
    else active.append(...nodes);
    sync();
    close();
  }
  const apply = () => {
    const v = text.trim(),
      t = escape(v);
    switch (dialog) {
      case "Paragraph borders":
        paragraphChange({ border: "1pt solid " + text, padding: "6pt" });
        return;
      case "Shading":
        paragraphChange({ backgroundColor: text });
        return;
      case "Process diagram": {
        const nodes = v.split("\n").filter((x) => x.trim());
        if (nodes.length < 2 || nodes.length > 6)
          return notice("Enter two to six steps");
        return insert(
          '<table style="width:100%"><tr>' +
            nodes
              .map(
                (n, i) =>
                  '<td style="text-align:center;padding:10px;background-color:' +
                  (i % 2 ? "#e2f2ee" : "#e5efff") +
                  '">' +
                  escape(n) +
                  "</td>",
              )
              .join("<td>→</td>") +
            "</tr></table><p><br></p>",
        );
      }
      case "Watermark":
        patch({ watermark: v });
        break;
      case "Page color":
        patch({ pageColor: text });
        break;
      case "Page borders":
        patch({ pageBorder: text });
        break;
      case "Cover page": {
        const root = el.current;
        root.insertAdjacentHTML(
          "afterbegin",
          '<h1 style="text-align:center;margin-top:120px">' +
            t +
            '</h1><p style="text-align:center">' +
            lines(other) +
            '</p><hr data-break="1">',
        );
        sync();
        break;
      }
      case "Quick Parts":
        if (!selection()?.toString().trim())
          return notice("Select the text to save first");
        if (parts.length >= 100) return notice("Remove a saved part first");
        patch({ parts: [...parts, { name: v, text: selection().toString() }] });
        break;
      case "Text box":
        return insert(
          '<table style="border-collapse:collapse;width:60%"><tr><td style="border:1pt solid #436992;padding:12px">' +
            lines(v) +
            "</td></tr></table><p><br></p>",
        );
      case "WordArt":
        return insert(
          '<span style="font-family:Georgia;font-size:32pt;color:#175bad;font-weight:bold;font-style:italic;text-shadow:2px 2px #bbdafa">' +
            t +
            "</span>",
        );
      case "Signature line":
        return insert("<p>____________________________</p><p>" + t + "</p>");
      case "Envelope":
        return insert(
          "<p>" +
            lines(other) +
            '</p><p style="text-align:center;margin-top:70px">' +
            lines(v) +
            '</p><hr data-break="1"><p><br></p>',
        );
      case "Labels": {
        const values = v.split(/\n\s*\n/).slice(0, 60);
        let html = "";
        for (let i = 0; i < values.length; i += 3)
          html +=
            "<tr>" +
            [0, 1, 2]
              .map(
                (k) =>
                  '<td style="width:33%;height:92px;padding:10px">' +
                  lines(values[i + k] || "") +
                  "</td>",
              )
              .join("") +
            "</tr>";
        return insert(
          '<table style="width:100%">' + html + "</table><p><br></p>",
        );
      }
      case "Chart": {
        const values = v
          .split("\n")
          .map((x) => x.split(","))
          .map(([label, n]) => [label, Number(n)] as const);
        if (
          values.length > 25 ||
          values.some(([l, n]) => !l || !Number.isFinite(n) || n < 0)
        )
          return notice("Enter up to 25 labels and nonnegative numbers");
        const max = Math.max(1, ...values.map((x) => x[1]));
        return insert(
          '<table style="width:100%">' +
            values
              .map(
                ([label, n]) =>
                  "<tr><td>" +
                  escape(label) +
                  '</td><td style="color:#2671ba">' +
                  "█".repeat(Math.round((n / max) * 16)) +
                  "</td><td>" +
                  n +
                  "</td></tr>",
              )
              .join("") +
            "</table><p><br></p>",
        );
      }
      case "Mark entry":
      case "Mark citation": {
        const r = selection();
        if (!r || r.collapsed) return notice("Select the reference text first");
        const which = dialog === "Mark entry" ? "index" : "authority";
        const n = document.createElement("span");
        n.dataset[which] = v;
        try {
          r.surroundContents(n);
        } catch {
          return notice("Select text within a single formatted run");
        }
        sync();
        break;
      }
      case "Index":
      case "Table of authorities":
      case "Table of figures":
        return generate(dialog);
    }
    close();
  };
  const color = [
    "Page color",
    "Page borders",
    "Shading",
    "Paragraph borders",
  ].includes(dialog);
  const generated = [
    "Index",
    "Table of authorities",
    "Table of figures",
  ].includes(dialog);
  const multiline = [
    "Envelope",
    "Text box",
    "Labels",
    "Chart",
    "Process diagram",
  ].includes(dialog);
  return (
    <>
      {tab === "Home" &&
        extra("Formatting", [
          [Paintbrush, "Format Painter", painter, painting],
          popup(CaseSensitive, "Change case"),
          [ArrowDownAZ, "Sort text", sort],
          popup(Square, "Paragraph borders", "#2b62a0"),
          popup(Palette, "Shading", "#d9eafa"),
          popup(LetterText, "Text effects"),
          [Pilcrow, "Show marks", () => setMarks(!marks), marks],
        ])}
      {tab === "Insert" &&
        extra("Page & text", [
          popup(FileText, "Cover page", name),
          popup(Shapes, "Shapes"),
          popup(Text, "Process diagram", "Plan\nCreate\nReview"),
          [LetterText, "Drop cap", dropCap],
          popup(ChartColumn, "Chart", "January,12\nFebruary,18\nMarch,9"),
          popup(Box, "Text box"),
          popup(Type, "WordArt"),
          popup(FileStack, "Quick Parts"),
          popup(Signature, "Signature line"),
          popup(TextCursorInput, "Symbol"),
        ])}
      {tab === "Design" &&
        extra("Page background", [
          popup(Stamp, "Watermark", data.watermark || "DRAFT"),
          popup(Palette, "Page color", data.pageColor || "#ffffff"),
          popup(Square, "Page borders", data.pageBorder || "#315780"),
        ])}
      {tab === "Layout" &&
        extra("Line numbering", [
          [
            ListOrdered,
            "Line numbers",
            () => patch({ lineNumbers: !data.lineNumbers }),
            data.lineNumbers,
          ],
        ])}
      {tab === "References" &&
        extra("Sources & lists", [
          popup(Library, "Manage sources"),
          [
            ClipboardList,
            "Update lists",
            () => {
              refresh();
              notice("Updated generated lists and citations");
            },
          ],
          popup(BookMarked, "Bibliography"),
          popup(ClipboardList, "Table of figures"),
          [
            Tags,
            "Mark entry",
            () => ask("Mark entry", selection()?.toString() || ""),
          ],
          popup(BookA, "Index"),
          [
            TextQuote,
            "Mark citation",
            () => ask("Mark citation", selection()?.toString() || ""),
          ],
          popup(BookOpen, "Table of authorities"),
        ])}
      {tab === "Mailings" &&
        extra("Create", [popup(Mail, "Envelope"), popup(Tags, "Labels")])}
      {tab === "Review" &&
        extra("Speech & statistics", [
          [Volume2, speaking ? "Stop reading" : "Read aloud", aloud, speaking],
          popup(Hash, "Word count"),
        ])}
      {tab === "View" &&
        extra("Reading & workspace", [
          ...modes.map((v, i) => [
            [PanelTop, BookOpen, Monitor, AlignLeft][i],
            v + " mode",
            () => setView(v),
            view === v,
          ]),
          [Grid3X3, "Gridlines", () => setGrid(!grid), grid],
          [Columns2, "Split view", () => setSplit(!split), split],
        ])}
      {tab === "File" && extra("Information", [popup(Info, "Properties")])}
      {dialog &&
        createPortal(
          <div
            className="wxShade"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) close();
            }}
          >
            <section role="dialog" aria-label={dialog} className="wxDialog">
              <header>
                <h2>{dialog}</h2>
                <button title="Close dialog" onClick={close}>
                  <X />
                </button>
              </header>
              {dialog === "Shapes" ? (
                ["Rectangle", "Oval", "Diamond", "Arrow"].map((k) => (
                  <button key={k} onClick={() => shape(k)}>
                    {k}
                  </button>
                ))
              ) : dialog === "Text effects" ? (
                Object.entries({
                  Shadow: { textShadow: "2px 2px 3px #8393af" },
                  Outline: {
                    WebkitTextStroke: "1px #175bad",
                    color: "#ffffff",
                  },
                  Glow: { textShadow: "0 0 5px #14b8a6" },
                  Clear: {
                    textShadow: "none",
                    WebkitTextStroke: "0px",
                    color: "inherit",
                  },
                }).map(([label, values]) => (
                  <button key={label} onClick={() => applyStyle(values)}>
                    {label}
                  </button>
                ))
              ) : dialog === "Symbol" ? (
                <div className="wxSymbols">
                  {Array.from(
                    "©®™§¶†‡•…–—«»“”‘’±×÷≠≈≤≥∞√∑∫πµ∆αβγδλ₹€£¥¢°½¼¾←↑→↓✓✗★☆♥♣♦♠",
                  ).map((s) => (
                    <button key={s} onClick={() => insert(s)}>
                      {s}
                    </button>
                  ))}
                </div>
              ) : dialog === "Change case" ? (
                ["UPPERCASE", "lowercase", "Title Case", "Sentence case"].map(
                  (title, i) => (
                    <button
                      key={title}
                      onClick={() =>
                        transform((n) => {
                          const t = n.data.toLocaleLowerCase();
                          n.data =
                            i === 0
                              ? t.toLocaleUpperCase()
                              : i === 1
                                ? t
                                : t.replace(
                                    i === 2
                                      ? /\p{L}[\p{L}\p{M}]*/gu
                                      : /(?:^|[.!?]\s+)\p{L}/gu,
                                    (x) =>
                                      x
                                        .slice(0, i === 2 ? 1 : x.length)
                                        .toLocaleUpperCase() +
                                      (i === 2 ? x.slice(1) : ""),
                                  );
                        })
                      }
                    >
                      {title}
                    </button>
                  ),
                )
              ) : dialog === "Properties" || dialog === "Word count" ? (
                <>
                  <strong>{name}</strong>
                  {[active.innerText, selection()?.toString()].map((s, i) =>
                    s ? (
                      <p key={i}>
                        {i ? "Selection" : "Document"} ·{" "}
                        {s.trim().split(/\s+/).filter(Boolean).length} words ·{" "}
                        {Array.from(s).length} characters ·{" "}
                        {Array.from(s.replace(/\s/g, "")).length} excluding
                        spaces
                      </p>
                    ) : null,
                  )}
                  <p>
                    {data.paper || "A4"} ·{" "}
                    {data.landscape ? "Landscape" : "Portrait"} ·{" "}
                    {active.querySelectorAll("p,h1,h2,h3,h4,h5,h6").length}{" "}
                    paragraphs · {active.querySelectorAll("img").length} images
                  </p>
                </>
              ) : ["Manage sources", "Bibliography"].includes(dialog) ? (
                <>
                  <label>
                    Citation style
                    <select
                      value={style}
                      onChange={(e) => refresh(sources, e.target.value)}
                    >
                      {styles.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </label>
                  {sources.map((s, i) => (
                    <div className="row" key={i}>
                      <span>{citation(s, style, true)}</span>
                      <button
                        onClick={() => {
                          const span = document.createElement("span");
                          span.dataset.cite = s.tag;
                          span.textContent = citation(s, style);
                          const r =
                            selection()?.cloneRange() || document.createRange();
                          if (!selection()) r.selectNodeContents(active);
                          r.collapse(false);
                          const space = document.createTextNode("\u00a0");
                          r.insertNode(span);
                          span.after(space);
                          r.setStartAfter(space);
                          r.collapse(true);
                          range.current = r;
                          patch({ html: active.innerHTML, sources });
                          close();
                        }}
                      >
                        Cite
                      </button>
                      {dialog === "Manage sources" && (
                        <button
                          onClick={() => {
                            setEditing(i);
                            edit({
                              author: s.author,
                              year: s.year,
                              title: s.title,
                              publisher: s.publisher,
                            });
                          }}
                        >
                          Edit
                        </button>
                      )}
                      <button
                        disabled={
                          editing !== -1 ||
                          Array.from<HTMLElement>(
                            active.querySelectorAll("[data-cite]"),
                          ).some((n) => n.dataset.cite === s.tag)
                        }
                        onClick={() =>
                          refresh(sources.filter((_, k) => k !== i))
                        }
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                  {dialog === "Bibliography" ? (
                    <button
                      className="primary"
                      disabled={!sources.length}
                      onClick={() => generate("Bibliography")}
                    >
                      Insert bibliography
                    </button>
                  ) : (
                    <>
                      {Object.keys(source).map((k) => (
                        <label key={k}>
                          {k}
                          <input
                            value={source[k]}
                            maxLength={200}
                            onChange={(e) =>
                              edit({ ...source, [k]: e.target.value })
                            }
                          />
                        </label>
                      ))}
                      <button
                        className="primary"
                        disabled={
                          (editing === -1 && sources.length >= 500) ||
                          Object.values(source).some((s) => !s.trim())
                        }
                        onClick={() => {
                          const next = sources.slice();
                          if (editing < 0)
                            next.push({
                              ...source,
                              tag:
                                "Omega" +
                                crypto.randomUUID().replaceAll("-", ""),
                            });
                          else
                            next[editing] = {
                              ...source,
                              tag: sources[editing].tag,
                            };
                          refresh(next);
                          setEditing(-1);
                          edit(sourceBlank);
                        }}
                      >
                        {editing < 0 ? "Add source" : "Save source"}
                      </button>
                    </>
                  )}
                  <small>
                    Editing a book or changing styles updates its citations and
                    the bibliography in this project. Remove cited text before
                    deleting a source.
                  </small>
                </>
              ) : (
                <>
                  {dialog === "Quick Parts" &&
                    parts.map((p, i) => (
                      <div className="row" key={i}>
                        <button
                          onClick={() => {
                            cmd("insertText", p.text);
                            close();
                          }}
                        >
                          {p.name}
                        </button>
                        <button
                          onClick={() =>
                            patch({ parts: parts.filter((_, k) => i !== k) })
                          }
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  {generated ? (
                    <>
                      <p>
                        Update lists after changing entries. Book layout adds
                        page numbers.
                      </p>
                      {list().map((s, i) => (
                        <div key={i}>{s}</div>
                      ))}
                    </>
                  ) : (
                    <>
                      {dialog === "Labels" && (
                        <small>
                          Separate addresses with a blank line. Three columns,
                          up to 60 addresses.
                        </small>
                      )}
                      {dialog === "Chart" && (
                        <small>
                          One label and value per line, separated by a comma.
                          Inserts an editable bar table.
                        </small>
                      )}
                      <label>
                        {dialog === "Quick Parts"
                          ? "Name for selected text"
                          : dialog === "Envelope"
                            ? "Delivery address"
                            : dialog}
                        {multiline ? (
                          <textarea
                            value={text}
                            onChange={(e) => write(e.target.value)}
                            rows={5}
                            autoFocus
                          />
                        ) : (
                          <input
                            type={color ? "color" : "text"}
                            maxLength={80}
                            value={text}
                            onChange={(e) => write(e.target.value)}
                            autoFocus
                          />
                        )}
                      </label>
                      {["Cover page", "Envelope"].includes(dialog) && (
                        <label>
                          {dialog === "Envelope"
                            ? "Return address"
                            : "Subtitle"}
                          <textarea
                            value={other}
                            onChange={(e) => second(e.target.value)}
                          />
                        </label>
                      )}
                    </>
                  )}
                  <div className="row">
                    <button
                      className="primary"
                      disabled={generated ? !list().length : !text.trim()}
                      onClick={apply}
                    >
                      Apply
                    </button>
                    {(color || dialog === "Watermark") && (
                      <button
                        onClick={() => {
                          if (dialog === "Paragraph borders")
                            return paragraphChange({ border: "", padding: "" });
                          if (dialog === "Shading")
                            return paragraphChange({ backgroundColor: "" });
                          patch({
                            [dialog === "Watermark"
                              ? "watermark"
                              : dialog === "Page color"
                                ? "pageColor"
                                : "pageBorder"]: undefined,
                          });
                          close();
                        }}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </>
              )}
            </section>
          </div>,
          document.body,
        )}
    </>
  );
}
