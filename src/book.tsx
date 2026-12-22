import { sectionFields, folioText, folioLabel } from "./folio";
import { folioFormat, folioStart } from "./folio";
import { hasTwoLines, inlineContent } from "./inlineFlow";
import { addLocators } from "./referenceLists";
import { pageArt } from "./pageArt";
import { Frames, flowFrames, overlaps } from "./frames";
import React, { useEffect, useRef, useState } from "react";
import { manuscript, fallbacks, parse } from "./review";
import { download } from "./model";
const trims = {
  A5: [148, 210],
  A4: [210, 297],
  "6 × 9 in": [152.4, 228.6],
  B5: [176, 250],
  Letter: [215.9, 279.4],
};
const mm = (v) => v + "mm";
function editableRuns(block: Element) {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  const runs: Text[] = [];
  while (walker.nextNode()) {
    const text = walker.currentNode as Text;
    if (
      !text.parentElement.closest(
        "a,sup,[data-ref],[data-caption],[data-comment],[data-merge],[data-math],[contenteditable=false]",
      )
    )
      runs.push(text);
  }
  return runs;
}
// Measure each cell against the remaining area using stable column widths.
// A horizontally merged cell keeps its colspan on every leaf.
function continueRow(
  row: HTMLTableRowElement,
  fits: () => boolean,
  fresh = false,
  relaxParagraphs = false,
) {
  if (
    (!fresh && row.dataset.keepRow === "yes") ||
    row.querySelector("table,hr,svg,video,[data-calc],[data-comment]")
  )
    return;
  const cells = Array.from(row.cells);
  if (cells.some((c) => c.rowSpan !== 1)) return;
  const widths = cells.map((c) => c.getBoundingClientRect().width);
  const tail = row.cloneNode(false) as HTMLTableRowElement;
  tail.style.height = "";
  if (fresh) row.style.height = "";
  const placeholders = cells.map((c, i) => {
    const blank = c.cloneNode(false) as HTMLTableCellElement;
    blank.style.width = widths[i] + "px";
    blank.style.boxSizing = "border-box";
    c.replaceWith(blank);
    return blank;
  });
  const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  let consumed = 0;
  for (const [i, c] of cells.entries()) {
    const { text, split, markers, keeps } = inlineContent(c);
    let active = placeholders[i];
    function test(prefix) {
      prefix.style.width = widths[i] + "px";
      prefix.style.boxSizing = "border-box";
      active.replaceWith(prefix);
      active = prefix;
      return fits();
    }
    if (test(c)) {
      tail.append(placeholders[i]);
      consumed += text.length;
      continue;
    }
    if (!text.length) return;
    let keep = 0;
    const cuts = Array.from(segmenter.segment(text), (g) => g.index).filter(
      (i) => {
        if (!i) return true;
        while (keep < keeps.length && keeps[keep][1] <= i) keep++;
        return (
          !markers.has(i) &&
          (relaxParagraphs || keep === keeps.length || i < keeps[keep][0])
        );
      },
    );
    let lo = 0,
      hi = cuts.length - 1;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (test(split(cuts[mid])[0])) lo = mid;
      else hi = mid - 1;
    }
    if (!lo) return;
    // Avoid separating a footnote marker from its word.
    let word = lo;
    while (
      word > 0 &&
      cuts[word] === cuts[word - 1] + 1 &&
      !/[\s\uFFFC]/.test(text[cuts[word] - 1])
    )
      word--;
    const pos = cuts[word || lo];
    const [a, b] = split(pos);
    if (!test(a)) return;
    consumed += pos;
    b.style.width = widths[i] + "px";
    b.style.boxSizing = "border-box";
    tail.append(b);
  }
  if (consumed && (tail.textContent || tail.querySelector("img,br")) && fits())
    return tail;
}
export function Book({ data, update, close, name, notice }) {
  const opts = {
    trim: "A5",
    customWidth: 148,
    customHeight: 210,
    marks: false,
    booklet: false,
    running: false,
    bleed: 3,
    inside: 21,
    outside: 15,
    top: 19,
    master: "Classic",
    left: data.evenAndOddHeaders ? data.evenHeader || "" : data.header || name,
    right: data.header || name,
    paper: "#ffffff",
    ...data.book,
  };
  const [width, height] =
    opts.trim === "Custom"
      ? [opts.customWidth, opts.customHeight]
      : trims[opts.trim] || trims.A5;
  const [checks, check] = useState([]),
    [chapters, list] = useState([]);
  function move(index, dir) {
    const root = parse(data.html),
      titles = Array.from(root.children).filter((n) => n.tagName === "H1");
    const from = titles[index],
      stop = titles[index + 1],
      before = dir === 1 ? titles[index + 2] : titles[index - 1];
    if (!from || !titles[index + dir]) return;
    const range = document.createRange();
    range.setStartBefore(from);
    if (stop) range.setEndBefore(stop);
    else range.setEnd(root, root.childNodes.length);
    root.insertBefore(range.extractContents(), before || null);
    update({ ...data, html: root.innerHTML });
  }
  const w = width + 2 * opts.bleed,
    h = height + 2 * opts.bleed;
  const [editing, edit] = useState(false),
    [press, profile] = useState("rgb"),
    [saving, saveState] = useState(false);
  const caret = useRef<{ index: string; offset: number; top: number }>(null);
  function commitText(e) {
    const n = e.target as HTMLElement;
    if (!editing || n.dataset.editBlock == null || e.nativeEvent?.isComposing)
      return;
    const host = surface.current,
      index = n.dataset.editBlock;
    const fragments = Array.from(
      host.querySelectorAll<HTMLElement>('[data-edit-block="' + index + '"]'),
    );
    const root = parse(data.html),
      [block, run] = index.split(".").map(Number),
      parent = root.children[block],
      original = parent && (run == null ? parent : editableRuns(parent)[run]);
    if (!original) return;
    const sel = getSelection();
    const before = document.createRange();
    before.selectNodeContents(n);
    if (sel.rangeCount && n.contains(sel.focusNode))
      before.setEnd(sel.focusNode, sel.focusOffset);
    const offset =
      fragments
        .slice(0, fragments.indexOf(n))
        .reduce((v, b) => v + b.textContent.length, 0) +
      before.toString().length;
    caret.current = { index, offset, top: host.parentElement.scrollTop };
    original.textContent = fragments.map((f) => f.textContent).join("");
    if (!original.textContent && original instanceof Element)
      original.append(document.createElement("br"));
    update({ ...data, html: root.innerHTML });
  }
  const [masterName, titleMaster] = useState("");
  const masters = Array.isArray(opts.templates) ? opts.templates : [];
  const surface = useRef<HTMLDivElement>(null);
  const [status, set] = useState("Composing pages…"),
    [ready, enable] = useState(false);
  const patch = (o) => update({ ...data, book: { ...opts, ...o } });
  useEffect(() => {
    let active = true;
    const host = surface.current;
    enable(false);
    async function compose() {
      const root = manuscript(data);
      root
        .querySelectorAll("[data-edit-block]")
        .forEach((n) => n.removeAttribute("data-edit-block"));
      if (editing) {
        let index = 0;
        for (const n of Array.from(root.children) as HTMLElement[]) {
          if (n.hasAttribute("data-contents")) continue;
          if (n.matches("p,h1,h2,h3,h4,h5,h6,blockquote,pre")) {
            if (!n.children.length || n.innerHTML === "<br>")
              n.dataset.editBlock = String(index);
            else
              editableRuns(n).forEach((t, i) => {
                const span = document.createElement("span");
                span.dataset.editBlock = index + "." + i;
                t.replaceWith(span);
                span.append(t);
              });
          }
          index++;
        }
      }
      list(
        Array.from(root.children)
          .filter((n) => n.tagName === "H1")
          .map((n) => n.textContent),
      );
      const hooks = Array.from(root.querySelectorAll("sup[data-note]"));
      hooks.forEach((a, i) => (a.textContent = String(i + 1)));
      root
        .querySelectorAll<HTMLElement>("sup[data-endnote]")
        .forEach((n, i) => {
          n.textContent = String(i + 1);
          if (!i) {
            const title = document.createElement("h2");
            title.textContent = "Endnotes";
            title.style.breakAfter = "avoid";
            root.append(title);
          }
          const line = document.createElement("p");
          line.textContent = i + 1 + ". " + n.dataset.endnote;
          root.append(line);
        });
      // Use the same embedded serif for unstyled book text on every host.
      // Explicit manuscript and run-level fonts still take precedence.
      const bodyFont =
        (data.font ? data.font + "," : "") + "Tinos," + fallbacks;
      const temp = document.createElement("div");
      temp.className = "bookprobe";
      temp.style.fontFamily = bodyFont;
      temp.innerHTML = root.innerHTML;
      host.replaceChildren(temp);
      await Promise.all(
        Array.from(temp.querySelectorAll("img")).map((img) => img.decode()),
      );
      // The hidden probe does not include generated running heads or notes.
      // Resolve their faces before measuring the first leaf.
      await Promise.all(
        [
          "400 9pt Arimo",
          "700 32pt Arimo",
          "400 9pt Tinos",
          "700 28pt Tinos",
        ].map((face) => document.fonts.load(face)),
      );
      await document.fonts.ready;
      if (!active) return;
      const map = [];
      function layout() {
        host.replaceChildren();
        let initial = Number(data.pageStart ?? 1),
          first = 1,
          format = data.pageFormat ?? "decimal",
          sectionText = {
            firstHeader: data.firstHeader,
            firstFooter: data.firstFooter,
            firstNumbers: data.firstNumbers,
            firstPageCount: data.firstPageCount,
            firstSectionCount: data.firstSectionCount,
            sectionCount: data.sectionCount,
            evenSectionCount: data.evenSectionCount,
            titlePage: data.titlePage,
          };
        const openings = new Set<number>([0]);
        const pageText = [];
        const numberOf = (i: number) => folioText(initial + i - first, format);
        let body,
          foot,
          count = 0,
          chapter = "";
        const page = () => {
          const even = ++count % 2 === 0,
            block = document.createElement("section");
          pageText[count - 1] = sectionText;
          block.dataset.folio = numberOf(count);
          block.className = "leaf " + opts.master;
          Object.assign(block.style, {
            width: mm(w),
            height: mm(h),
            ...pageArt(data),
            backgroundColor: data.pageColor || opts.paper,
            padding: [
              opts.top + opts.bleed,
              (even ? opts.inside : opts.outside) + opts.bleed,
              opts.top + opts.bleed,
              (even ? opts.outside : opts.inside) + opts.bleed,
            ]
              .map(mm)
              .join(" "),
          });
          const head = document.createElement("div");
          head.className = "running";
          head.style.top = mm(opts.bleed + 7);
          head.style.textAlign = even ? "left" : "right";
          head.textContent =
            opts.master === "Minimal"
              ? ""
              : even
                ? opts.left
                : opts.running && chapter
                  ? chapter
                  : opts.right;
          body = document.createElement("div");
          body.className = "typeset";
          Object.assign(body.style, {
            fontFamily: bodyFont,
            fontSize: (data.points || 11) + "pt",
            columnCount: opts.frames === 2 ? 2 : "auto",
            columnGap: "7mm",
            columnFill: "auto",
            lineHeight: data.spacing ?? 1.5,
            letterSpacing: (data.tracking ?? 0) + "px",
          });
          foot = document.createElement("div");
          foot.className = "footnotes";
          const folio = document.createElement("div");
          folio.className = "folio";
          folio.style.bottom = mm(opts.bleed + 6);
          folio.style.textAlign = even ? "left" : "right";
          block.append(head, body, foot, folio);
          host.append(block);
        };
        page();
        function fits() {
          foot.replaceChildren();
          body.querySelectorAll("sup[data-note]").forEach((el) => {
            const n = document.createElement("div");
            n.textContent = el.textContent + ". " + el.dataset.note;
            foot.append(n);
          });
          return (
            body.scrollHeight <= body.clientHeight + 1 &&
            body.scrollWidth <= body.clientWidth + 1 &&
            foot.scrollHeight < body.parentElement.clientHeight * 0.6
          );
        }
        // Move a complete keep-with-next chain, including its page references.
        // Never create an empty page when the chain itself fills the page.
        function carry(following?: HTMLElement) {
          const chain: HTMLElement[] = [];
          let last = body.lastElementChild;
          while (last?.style.breakAfter === "avoid") {
            chain.unshift(last);
            last = last.previousElementSibling;
          }
          if (!chain.length || !last) return false;
          // If the full chain exceeds a fresh page, keep the heading with
          // the first lines here instead of pushing it to a leaf of its own.
          if (following) {
            const saved = Array.from(body.childNodes);
            body.replaceChildren(...chain, following);
            const whole = fits();
            body.replaceChildren(...saved);
            fits();
            if (!whole) return false;
          }
          chain.forEach((el) => el.remove());
          fits();
          page();
          body.append(...chain);
          for (const el of chain)
            if (el.dataset.headingNumber != null)
              map[+el.dataset.headingNumber] = numberOf(count);
          fits();
          return true;
        }
        for (const source of Array.from(root.childNodes)) {
          let n: any = source.cloneNode(true);
          if (n.nodeType === 3) {
            if (!n.textContent.trim()) continue;
            const p = document.createElement("p");
            p.append(n);
            n = p;
          }
          if (n.nodeType !== 1) continue;
          if (n.hasAttribute("data-section")) {
            const kind = n.dataset.section;
            if (kind !== "Continuous" && body.childNodes.length) page();
            if (
              (kind === "Odd page" && count % 2 === 0) ||
              (kind === "Even page" && count % 2 === 1)
            ) {
              body.parentElement.dataset.parityBlank = "true";
              page();
            }
            const restart = folioStart(n.dataset.restart);
            const nextFormat = folioFormat(n.dataset.numberFormat);
            if (restart != null || nextFormat) {
              if (restart != null) {
                initial = restart;
                first = count;
              }
              format = nextFormat ?? format;
              body.parentElement.dataset.folio = numberOf(count);
            }
            sectionText = sectionFields(sectionText, n.dataset);
            if (kind !== "Continuous" || !body.childNodes.length) {
              pageText[count - 1] = sectionText;
              openings.add(count - 1);
            }
            continue;
          }
          if (n.tagName === "H1") {
            chapter = n.textContent;
            if (
              !body.childNodes.length &&
              opts.running &&
              count % 2 &&
              opts.master !== "Minimal"
            )
              body.previousElementSibling.textContent = chapter;
          }
          if (n.hasAttribute("data-break")) {
            page();
            continue;
          }
          if (
            body.childNodes.length &&
            ((n.tagName === "H1" && n.style.breakBefore !== "auto") ||
              n.style.breakBefore === "page")
          )
            page();
          // Split tables at row boundaries or within eligible rows. Preserve
          // column settings and repeat leading header rows on continuation pages.
          if (n.tagName === "TABLE" && !n.querySelector("table") && !n.tFoot) {
            const rows = Array.from<HTMLTableRowElement>(n.rows);
            let first = 0;
            while (
              first < rows.length &&
              (rows[first].parentElement === n.tHead ||
                rows[first].dataset.repeat === "yes")
            )
              first++;
            // A row span can overlap another span. Move the connected rows as one unit.
            function groupEnd(start: number, limit: number) {
              let end = start + 1;
              for (let i = start; i < end; i++) {
                for (const cell of rows[i].cells) {
                  end = Math.max(
                    end,
                    cell.rowSpan ? Math.min(limit, i + cell.rowSpan) : limit,
                  );
                }
              }
              return end;
            }
            const crossesHeader = rows
              .slice(0, first)
              .some((row, i) =>
                Array.from(row.cells).some((cell) => i + cell.rowSpan > first),
              );
            if (!crossesHeader && first < rows.length) {
              // Auto layout otherwise recalculates column ratios from the
              // different text on each leaf. Measure the intact table once.
              if (
                rows.length > 1 &&
                !n.querySelector("colgroup,[rowspan],[colspan]") &&
                rows.every((r) => r.cells.length === rows[0].cells.length)
              ) {
                body.append(n);
                const widths = Array.from(
                  rows[0].cells,
                  (c) => c.getBoundingClientRect().width,
                );
                n.remove();
                const total = widths.reduce((sum, value) => sum + value, 0);
                if (total && widths.every((value) => value > 0)) {
                  const group = document.createElement("colgroup");
                  for (const width of widths) {
                    const col = document.createElement("col");
                    col.style.width = (100 * width) / total + "%";
                    group.append(col);
                  }
                  n.insertBefore(group, n.tHead ?? n.tBodies[0]);
                  n.style.tableLayout = "fixed";
                }
              }
              function fragment(cont) {
                const block = n.cloneNode(false);
                for (const child of n.children)
                  if (
                    child.tagName === "COLGROUP" ||
                    (!cont && child.tagName === "CAPTION")
                  )
                    block.append(child.cloneNode(true));
                for (let j = 0; j < first; j++)
                  block.createTHead().append(rows[j].cloneNode(true));
                body.append(block);
                return block.createTBody();
              }
              // A page break on the first paragraph of a cell starts the
              // whole row. Never put a break inside a vertically merged group.
              function startsPage(row: HTMLTableRowElement) {
                return Array.from(row.cells).some(
                  (cell) =>
                    (cell.firstElementChild as HTMLElement)?.style
                      .breakBefore === "page",
                );
              }
              function joinsNext(row: HTMLTableRowElement) {
                return Array.from(row.cells).some(
                  (cell) =>
                    (cell.lastElementChild as HTMLElement)?.style.breakAfter ===
                    "avoid",
                );
              }
              // A failed trial can mutate cell contents. Work on a clone so
              // a full row can still move intact when too little space remains.
              function tryPartial(
                row: HTMLTableRowElement,
                fresh = false,
                relaxParagraphs = false,
              ) {
                const trial = row.cloneNode(true) as HTMLTableRowElement;
                row.replaceWith(trial);
                const next = continueRow(trial, fits, fresh, relaxParagraphs);
                if (
                  next &&
                  (fresh || Array.from(trial.cells).some(hasTwoLines))
                ) {
                  if (
                    fresh &&
                    (trial.dataset.keepRow === "yes" || relaxParagraphs)
                  )
                    trial.dataset.relaxedKeep = "yes";
                  return next;
                }
                trial.replaceWith(row);
                fits();
              }
              if (startsPage(rows[first]) && body.childNodes.length) page();
              let part = fragment(false);
              let ignoreKeepUntil = first;
              for (let i = first; i < rows.length;) {
                if (i > first && startsPage(rows[i])) {
                  page();
                  part = fragment(true);
                }
                const boundary = groupEnd(i, rows.length);
                let end = boundary;
                if (i >= ignoreKeepUntil) {
                  while (
                    end < rows.length &&
                    joinsNext(rows[end - 1]) &&
                    !startsPage(rows[end])
                  )
                    end = groupEnd(end, rows.length);
                }
                let blockRows = rows.slice(i, end);
                part.append(...blockRows);
                if (fits()) {
                  i = end;
                  continue;
                }
                if (end > boundary) {
                  // Measure the chain with the repeating header on a clean
                  // leaf. Relax only soft keeps if it cannot fit as a unit.
                  const saved = Array.from(body.childNodes);
                  body.replaceChildren();
                  const probe = fragment(i !== first);
                  probe.append(...blockRows);
                  const possible = fits();
                  body.replaceChildren(...saved);
                  if (!possible) {
                    ignoreKeepUntil = end;
                    end = boundary;
                    blockRows = rows.slice(i, end);
                  }
                  part.append(...blockRows);
                  if (fits()) {
                    i = end;
                    continue;
                  }
                }
                i = end;
                const partial =
                  blockRows.length === 1 &&
                  (part.rows.length > 1 || body.childNodes.length > 1) &&
                  tryPartial(blockRows[0]);
                if (partial) {
                  page();
                  part = fragment(true);
                  part.append(partial);
                  blockRows = [partial];
                } else if (
                  part.rows.length > blockRows.length ||
                  body.childNodes.length > 1
                ) {
                  for (const row of blockRows) row.remove();
                  const cont = !!part.rows.length;
                  if (!cont) part.parentElement.remove();
                  fits();
                  const moved = !cont && carry();
                  if (!moved && body.childNodes.length) page();
                  part = fragment(cont);
                  part.append(...blockRows);
                  if (moved && !fits()) {
                    const tail =
                      blockRows.length === 1 && tryPartial(blockRows[0]);
                    if (!tail) {
                      part.parentElement.remove();
                      fits();
                    } else blockRows = [tail];
                    page();
                    part = fragment(!!tail);
                    part.append(...blockRows);
                  }
                }
                if (blockRows.length === 1 && !fits()) {
                  let current = blockRows[0];
                  for (let split = 0; split < 500 && !fits(); split++) {
                    // The row already had a chance to move intact. Relax a
                    // row keep only on a fresh leaf, then try paragraph keeps.
                    const next =
                      tryPartial(current, true) ??
                      tryPartial(current, true, true);
                    if (!next)
                      throw Error(
                        "Cannot split row on page " +
                          count +
                          ". Check Keep row together, merged cells and embedded objects.",
                      );
                    page();
                    part = fragment(true);
                    part.append(next);
                    current = next;
                  }
                }
                if (!fits())
                  throw Error(
                    "Table row or merged group too large on page " +
                      count +
                      ". Shorten the row or enlarge the page.",
                  );
              }
              continue;
            }
          }
          for (let turn = 0; turn < 2000; turn++) {
            body.append(n);
            if (fits()) {
              if (n.dataset.headingNumber != null)
                map[+n.dataset.headingNumber] = numberOf(count);
              break;
            }
            n.remove();
            fits();
            if (carry(n)) continue;
            if (
              (n.style.breakInside !== "avoid" || !body.childNodes.length) &&
              n.matches("p,div,pre,blockquote") &&
              !n.querySelector(
                "table,svg,video,img[data-flow=front],img[data-flow=behind]",
              ) &&
              (n.textContent.length > 1 || n.querySelector("img,br"))
            ) {
              const { text, split, markers } = inlineContent(n);
              const boundaries = (granularity: "word" | "grapheme") =>
                Array.from(
                  new Intl.Segmenter(undefined, { granularity }).segment(text),
                  (v) => v.index,
                )
                  .slice(1)
                  .filter(
                    (index) => !markers.has(index) && text[index] !== "\n",
                  );
              let cuts = boundaries("word");
              // Long identifiers may have no usable word boundary on a page.
              function fittingCut() {
                let lo = 0,
                  hi = cuts.length - 1,
                  best = -1;
                while (lo <= hi) {
                  const mid = (lo + hi) >> 1;
                  const a = split(cuts[mid])[0];
                  body.append(a);
                  const ok = fits();
                  a.remove();
                  if (ok) {
                    best = mid;
                    lo = mid + 1;
                  } else hi = mid - 1;
                }
                return best;
              }
              let best = fittingCut();
              if (best < 0 && !body.childNodes.length) {
                cuts = boundaries("grapheme");
                best = fittingCut();
              }
              // Measure both fragments at the actual print width, including
              // inline font changes. Keep at least two lines on each side.
              if (
                best >= 0 &&
                (n.style.widows ? +n.style.widows >= 2 : data.widows)
              ) {
                let low = 0,
                  high = best;
                best = -1;
                while (low <= high) {
                  const mid = (low + high) >> 1,
                    suffix = split(cuts[mid])[1];
                  body.append(suffix);
                  const enough = hasTwoLines(suffix);
                  suffix.remove();
                  if (enough) {
                    best = mid;
                    low = mid + 1;
                  } else high = mid - 1;
                }
                if (best >= 0) {
                  const prefix = split(cuts[best])[0];
                  body.append(prefix);
                  if (!hasTwoLines(prefix)) best = -1;
                  prefix.remove();
                }
              }
              if (best >= 0) {
                if (turn === 1999) throw Error("Pagination limit reached");
                const [a, b] = split(cuts[best]);
                body.append(a);
                fits();
                n = b;
                page();
                continue;
              }
            }
            if (carry()) continue;
            if (!body.childNodes.length)
              throw Error(
                "Oversized block on page " +
                  count +
                  ". Reduce its size or split the text.",
              );
            page();
            if (turn === 1999) throw Error("Pagination limit reached");
          }
        }
        const last = Math.max(0, ...(opts.boxes ?? []).map((b) => b.page));
        while (count < last) page();
        // Count physical leaves, including unnumbered section openings. Use
        // the section object as identity even when all its footers are linked.
        const lengths = new Map<object, number>();
        for (const part of pageText)
          lengths.set(part, (lengths.get(part) ?? 0) + 1);
        // The total is known only after flowing text and adding any blank leaves.
        host
          .querySelectorAll(".leaf")
          .forEach((leaf: HTMLElement, i: number) => {
            if (leaf.dataset.parityBlank) {
              leaf.replaceChildren();
              leaf.style.background = opts.paper;
              leaf.style.border = "none";
              return;
            }
            const footer = leaf.querySelector(".folio");
            const section = pageText[i];
            if (openings.has(i) && section.titlePage) {
              leaf.querySelector(".running").textContent =
                section.firstHeader || "";
              footer.textContent = [
                section.firstFooter,
                folioLabel(
                  leaf.dataset.folio,
                  section.firstNumbers,
                  section.firstPageCount,
                  section.firstSectionCount,
                  lengths.get(section),
                  count,
                ),
              ]
                .filter(Boolean)
                .join("   ·   ");
              return;
            }
            const even = data.evenAndOddHeaders && i % 2 === 1;
            const running = even ? section.evenHeader : section.header;
            if (running !== undefined && opts.master !== "Minimal")
              leaf.querySelector(".running").textContent = running;
            const show = even
              ? (section.evenNumbers ?? data.evenNumbers)
              : (section.numbers ?? (data.numbers || !data.evenAndOddHeaders));
            const total = even
              ? (section.evenPageCount ?? data.evenPageCount)
              : (section.pageCount ?? data.pageCount);
            footer.textContent = [
              even
                ? (section.evenFooter ?? data.evenFooter)
                : (section.footer ?? data.footer),
              folioLabel(
                leaf.dataset.folio,
                show,
                total,
                even ? section.evenSectionCount : section.sectionCount,
                lengths.get(section),
                count,
              ),
            ]
              .filter(Boolean)
              .join("   ·   ");
          });
        return count;
      }
      if (data.toc) {
        layout();
        root.querySelectorAll("[data-entry]").forEach((a: HTMLElement) => {
          const page = document.createElement("span");
          page.textContent = String(map[+a.dataset.entry] ?? "");
          page.style.float = "right";
          a.prepend(page);
        });
      }
      let count = layout();
      if (root.querySelector("p[data-locator]"))
        for (let pass = 0; pass < 4; pass++) {
          if (!addLocators(root, host)) break;
          count = layout();
        }
      if (editing) {
        host.querySelectorAll<HTMLElement>("[data-edit-block]").forEach((n) => {
          n.contentEditable = "plaintext-only";
          n.onbeforeinput = (e) => {
            if (
              ["insertParagraph", "insertLineBreak", "insertFromDrop"].includes(
                e.inputType,
              )
            )
              e.preventDefault();
          };
          n.onpaste = (e) => {
            e.preventDefault();
            document.execCommand(
              "insertText",
              false,
              e.clipboardData.getData("text/plain").replace(/[\r\n]+/g, " "),
            );
          };
        });
        const mark = caret.current;
        if (mark) {
          let offset = mark.offset;
          const pieces = Array.from(
            host.querySelectorAll<HTMLElement>(
              '[data-edit-block="' + mark.index + '"]',
            ),
          );
          for (const p of pieces) {
            if (offset > p.textContent.length && p !== pieces.at(-1)) {
              offset -= p.textContent.length;
              continue;
            }
            p.focus({ preventScroll: true });
            const text = p.firstChild?.nodeType === 3 ? p.firstChild : p;
            getSelection().collapse(
              text,
              text === p ? 0 : Math.min(offset, text.textContent.length),
            );
            host.parentElement.scrollTop = mark.top;
            break;
          }
          caret.current = null;
        }
      }
      set(count + " pages · " + width + " × " + height + " mm");
      const frameError = flowFrames(host, opts, width, height, patch);
      const issues = [];
      if (host.querySelector("[data-relaxed-keep]"))
        issues.push("An oversized table row continued despite a keep setting.");
      if (overlaps(host))
        issues.push("Check frame overlap with page content or other frames");
      if (frameError) {
        issues.push(frameError);
        set(frameError);
      }
      const low = Array.from(host.querySelectorAll("img")).filter(
        (img) =>
          img.clientWidth && (img.naturalWidth * 96) / img.clientWidth < 250,
      ).length;
      if (low) issues.push(low + " image(s) below 250 ppi at layout size");
      if (!opts.bleed) issues.push("No bleed");
      if (
        host.querySelectorAll(".running,.folio").length &&
        Array.from(host.querySelectorAll(".running,.folio")).some(
          (n) => n.scrollWidth > n.clientWidth + 1,
        )
      )
        issues.push("Check long running text");
      if (opts.booklet && count % 4)
        issues.push(4 - (count % 4) + " blank page(s) added for folding");
      check(issues);
      enable(!frameError);
    }
    compose().catch((err) => {
      if (active) set(String(err));
    });
    return () => {
      active = false;
    };
  }, [data, editing]);
  async function exportBook() {
    saveState(true);
    try {
      if (!window.office?.printBytes) {
        window.print();
        return;
      }
      const { PDFDocument } = await import("pdf-lib");
      const pdf = await PDFDocument.load(await window.office.printBytes());
      const unit = 72 / 25.4;
      if (pdf.getPageCount() !== surface.current.children.length)
        throw Error("PDF page count differs from the preview");
      for (const page of pdf.getPages()) {
        const size = page.getSize();
        if (
          Math.abs(size.width - w * unit) > 2 ||
          Math.abs(size.height - h * unit) > 2
        )
          throw Error(
            "Print dimensions differ from the selected trim and bleed",
          );
        page.setTrimBox(
          (size.width - width * unit) / 2,
          (size.height - height * unit) / 2,
          width * unit,
          height * unit,
        );
        page.setBleedBox(0, 0, size.width, size.height);
      }
      let output = pdf;
      if (opts.marks || opts.booklet) {
        output = await PDFDocument.create();
        const pages = await output.embedPages(pdf.getPages());
        const pad = opts.marks ? 18 : 0,
          sw = w * unit + pad * 2,
          sh = h * unit + pad * 2;
        const sheets = [];
        if (opts.booklet) {
          const count = Math.ceil(pages.length / 4) * 4;
          for (let i = 0; i < count / 2; i++)
            sheets.push(i % 2 ? [i, count - 1 - i] : [count - 1 - i, i]);
        } else pages.forEach((_, i) => sheets.push([i]));
        for (const sides of sheets) {
          const leaf = output.addPage([sw * sides.length, sh]);
          if (!opts.booklet) {
            leaf.setTrimBox(
              pad + opts.bleed * unit,
              pad + opts.bleed * unit,
              width * unit,
              height * unit,
            );
            leaf.setBleedBox(pad, pad, w * unit, h * unit);
          }
          sides.forEach((index, col) => {
            const x = col * sw;
            if (pages[index])
              leaf.drawPage(pages[index], {
                x: x + pad,
                y: pad,
                width: w * unit,
                height: h * unit,
              });
            if (opts.marks)
              for (const a of [0, 1])
                for (const b of [0, 1]) {
                  const tx =
                      x +
                      (a
                        ? sw - pad - opts.bleed * unit
                        : pad + opts.bleed * unit),
                    ty = b
                      ? sh - pad - opts.bleed * unit
                      : pad + opts.bleed * unit;
                  leaf.drawLine({
                    start: { x: tx, y: b ? sh - 3 : 3 },
                    end: { x: tx, y: b ? sh - 15 : 15 },
                    thickness: 0.35,
                  });
                  leaf.drawLine({
                    start: { x: x + (a ? sw - 3 : 3), y: ty },
                    end: { x: x + (a ? sw - 15 : 15), y: ty },
                    thickness: 0.35,
                  });
                }
          });
        }
      }
      const bytes = new Uint8Array(await output.save());
      const converted =
        press === "rgb" ? bytes : await window.office.pressPDF(bytes, press);
      await download(
        name +
          (opts.booklet ? " - Booklet" : " - Book") +
          (press === "rgb" ? "" : " - " + press) +
          ".pdf",
        new Blob([new Uint8Array(converted)]),
      );
    } catch (e) {
      notice(String(e));
    } finally {
      saveState(false);
    }
  }
  return (
    <div className="book">
      <style>
        {"@media print{@page{size:" +
          w +
          "mm " +
          h +
          "mm;margin:0; @top-left{content:none}@bottom-left{content:none}@bottom-right{content:none}}}"}
      </style>
      <div className="tools">
        <button onClick={close}>← Editor</button>
        <b>Book layout</b>
        <small>{status}</small>
        <div className="grow" />
        <button
          aria-pressed={editing}
          className={editing ? "chosen" : ""}
          onClick={() => edit(!editing)}
        >
          {editing ? "Finish editing" : "Edit pages"}
        </button>
        {window.office?.pressPDF && (
          <select
            aria-label="Print profile"
            value={press}
            onChange={(e) => profile(e.target.value)}
          >
            <option value="rgb">RGB PDF</option>
            <option value="cmyk">CMYK PDF</option>
            <option value="pdfx">PDF/X-3 · CMYK</option>
            <option value="pdfa">PDF/A-2b · RGB</option>
          </select>
        )}
        <button
          className="primary"
          disabled={!ready || saving}
          onClick={exportBook}
        >
          {saving ? "Preparing PDF…" : "Export book PDF"}
        </button>
      </div>
      <div className="studio">
        <div className="spread">
          <div
            className="leaves"
            ref={surface}
            onInput={commitText}
            onCompositionEnd={commitText}
          />
        </div>
        <aside className="panel">
          {editing && (
            <small>
              Click highlighted text to edit in place. Use Editor to change
              formatting, edit across runs or insert paragraph breaks.
            </small>
          )}
          {press !== "rgb" && (
            <small>
              Uses a bundled default profile. Validate the final PDF with your
              printer or archive.
            </small>
          )}
          <style>
            {
              "@media screen {.storyFrame {outline:1px dashed #3982ca;cursor:move}}"
            }
          </style>
          <Frames {...{ opts, patch, width, height }} />
          <h3>Facing pages</h3>
          <label>
            Linked columns
            <select
              aria-label="Linked columns"
              value={opts.frames ?? 1}
              onChange={(e) => patch({ frames: +e.target.value })}
            >
              <option value={1}>Single</option>
              <option value={2}>Two columns</option>
            </select>
          </label>
          <label>
            Trim
            <select
              value={opts.trim}
              onChange={(e) => patch({ trim: e.target.value })}
            >
              {[...Object.keys(trims), "Custom"].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          {opts.trim === "Custom" &&
            ["customWidth", "customHeight"].map((k, i) => (
              <label key={k}>
                {i ? "Height" : "Width"} (mm)
                <input
                  type="number"
                  min="100"
                  max="450"
                  defaultValue={opts[k]}
                  onBlur={(e) => {
                    const v = Math.max(100, Math.min(450, +e.target.value));
                    e.target.value = String(v);
                    patch({ [k]: v });
                  }}
                />
              </label>
            ))}
          {["running", "marks", "booklet"].map((k, i) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={opts[k]}
                onChange={(e) => patch({ [k]: e.target.checked })}
              />
              {["Chapter headers", "Crop marks", "Booklet order"][i]}
            </label>
          ))}
          <details>
            <summary>Preflight ({checks.length})</summary>
            {checks.length ? (
              checks.map((k) => <p key={k}>{k}</p>)
            ) : (
              <p>No size or resolution warnings.</p>
            )}
            <small>
              RGB output. Check paper size and colour with your printer.
            </small>
          </details>
          <details>
            <summary>Chapters ({chapters.length})</summary>
            {chapters.map((title, i) => (
              <div className="row" key={i}>
                <button
                  onClick={() =>
                    surface.current.querySelectorAll("h1")[i]?.scrollIntoView()
                  }
                >
                  {title.slice(0, 17)}
                </button>
                <button disabled={!i} onClick={() => move(i, -1)}>
                  ↑
                </button>
                <button
                  disabled={i === chapters.length - 1}
                  onClick={() => move(i, 1)}
                >
                  ↓
                </button>
              </div>
            ))}
          </details>
          {["bleed", "inside", "outside", "top"].map((k, i) => (
            <label key={k}>
              {["Bleed", "Inside", "Outside", "Top / bottom"][i]} (mm)
              <input
                type="number"
                value={opts[k]}
                onChange={(e) =>
                  patch({
                    [k]: Math.min(
                      i ? 40 : 10,
                      Math.max(i ? 12 : 0, +e.target.value),
                    ),
                  })
                }
              />
            </label>
          ))}
          <h3>Page numbering</h3>
          <label>
            Start at
            <input
              aria-label="First page number"
              type="number"
              min={0}
              max={32767}
              value={data.pageStart ?? 1}
              onChange={(e) =>
                update({
                  ...data,
                  pageStart: Math.max(
                    0,
                    Math.min(32767, Math.trunc(+e.target.value)),
                  ),
                })
              }
            />
          </label>
          <select
            aria-label="Number style"
            value={data.pageFormat ?? "decimal"}
            onChange={(e) => update({ ...data, pageFormat: e.target.value })}
          >
            <option value="decimal">1, 2, 3</option>
            <option value="lowerRoman">i, ii, iii</option>
            <option value="upperRoman">I, II, III</option>
            <option value="lowerLetter">a, b, c</option>
            <option value="upperLetter">A, B, C</option>
          </select>
          <h3>Master pages</h3>
          <input
            aria-label="Master name"
            placeholder="Save this page design"
            maxLength={50}
            value={masterName}
            onChange={(e) => titleMaster(e.target.value)}
          />
          <button
            disabled={!masterName.trim()}
            onClick={() => {
              const { templates, boxes, story, storySize, ...settings } = opts;
              patch({
                templates: [
                  ...masters.filter((t) => t.name !== masterName.trim()),
                  { name: masterName.trim(), settings },
                ],
              });
              titleMaster("");
            }}
          >
            Save master
          </button>
          {masters.map((t) => (
            <div className="row" key={t.name}>
              <button onClick={() => patch(t.settings)}>Apply {t.name}</button>
              <button
                title={"Remove " + t.name}
                onClick={() =>
                  patch({ templates: masters.filter((v) => v.name !== t.name) })
                }
              >
                Remove
              </button>
            </div>
          ))}
          <select
            aria-label="Master"
            value={opts.master}
            onChange={(e) => patch({ master: e.target.value })}
          >
            <option>Classic</option>
            <option>Modern</option>
            <option>Minimal</option>
          </select>
          <label>
            Background
            <input
              type="color"
              value={opts.paper}
              onChange={(e) => patch({ paper: e.target.value })}
            />
          </label>
          <input
            aria-label="Left header"
            value={opts.left}
            onChange={(e) => patch({ left: e.target.value })}
          />
          <input
            aria-label="Right header"
            value={opts.right}
            onChange={(e) => patch({ right: e.target.value })}
          />
          <small>
            Heading 1 starts a chapter. Check the facing pages before printing.
            Background colour extends into the bleed.
          </small>
        </aside>
      </div>
    </div>
  );
}
