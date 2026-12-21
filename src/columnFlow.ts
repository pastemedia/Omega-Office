import { placeTracks, type Track } from "./writerColumns";
import { inlineContent, hasTwoLines } from "./inlineFlow";

// Lay out an isolated copy. If a block cannot be placed safely, leave
// the entire section intact for Chromium's native column pagination.
export function flowColumns(
  root: HTMLElement,
  part: HTMLElement,
  tracks: Track[],
  room: number,
  height: number,
) {
  const blocks = Array.from(part.children) as HTMLElement[];
  if (
    !blocks.length ||
    blocks.length > 1500 ||
    part.textContent.length > 200000 ||
    blocks.some(
      (b) =>
        !b.matches("p,h1,h2,h3,h4,h5,h6,blockquote") ||
        b.querySelector(
          "img,table,hr,ul,ol,div,p,svg,video,[contenteditable=false],[data-ref],[data-math]",
        ),
    )
  )
    return false;
  const weight = tracks.reduce((sum, t) => sum + t.width, 0);
  // Reserve a few CSS pixels for physical page rounding in the PDF engine.
  const available =
    room - 3 - tracks.slice(0, -1).reduce((sum, t) => sum + t.space / 15, 0);
  const widths = tracks.map((t) => (available * t.width) / weight);
  if (!(height > 40) || widths.some((w) => !(w >= 32))) return false;
  const probe = root.cloneNode(false) as HTMLElement;
  probe.removeAttribute("contenteditable");
  Object.assign(probe.style, {
    position: "absolute",
    left: "-100000px",
    top: "0",
    visibility: "hidden",
    zoom: "1",
    columnCount: "auto",
    padding: "0",
    minHeight: "0",
    width: room + "px",
  });
  const cell = document.createElement("div");
  cell.style.display = "flow-root";
  const continuation = cell.cloneNode(false) as HTMLElement;
  probe.append(cell, continuation);
  root.after(probe);
  let budget = 8000;
  function layout(input: HTMLElement[], limit: number) {
    const queue = input.slice(),
      columns: HTMLElement[][] = [];
    for (const width of widths) {
      cell.replaceChildren();
      cell.style.width = width + "px";
      continuation.style.width =
        widths[(columns.length + 1) % widths.length] + "px";
      const fits = () =>
        --budget >= 0 && cell.getBoundingClientRect().height <= limit;
      while (queue.length && budget > 0) {
        const block = queue[0];
        const copy = block.cloneNode(true) as HTMLElement;
        cell.append(copy);
        if (fits()) {
          queue.shift();
          continue;
        }
        copy.remove();
        let cut = false;
        if (
          block.matches("p,blockquote") &&
          block.style.breakInside !== "avoid" &&
          block.style.breakAfter !== "avoid"
        ) {
          const { text, split } = inlineContent(block);
          const points = Array.from(
            text.matchAll(/[ \t\n]+(?=\S)/g),
            (m) => m.index + m[0].length,
          );
          let low = 0,
            high = points.length - 1,
            best = -1;
          while (low <= high && budget > 0) {
            const mid = (low + high) >> 1;
            const [prefix, suffix] = split(points[mid]);
            cell.append(prefix);
            // The following column can be wider. A long remainder may
            // turn into a single line there, so measure both sides.
            continuation.append(suffix);
            if (fits() && (block.style.widows === "1" || hasTwoLines(suffix))) {
              best = mid;
              low = mid + 1;
            } else high = mid - 1;
            prefix.remove();
            suffix.remove();
          }
          if (best >= 0) {
            const [prefix, suffix] = split(points[best]);
            cell.append(prefix);
            if (block.style.orphans !== "1" && !hasTwoLines(prefix))
              prefix.remove();
            else {
              queue[0] = suffix;
              cut = true;
            }
          }
        }
        if (!cut) {
          while (cell.lastElementChild) {
            const prior = cell.lastElementChild as HTMLElement;
            if (prior.style.breakAfter !== "avoid") break;
            prior.remove();
            queue.unshift(prior);
          }
        }
        break;
      }
      if (budget <= 0 || (!cell.children.length && queue.length)) return;
      columns.push(Array.from(cell.children) as HTMLElement[]);
    }
    return { columns, queue };
  }
  try {
    const output = document.createDocumentFragment();
    let remaining = blocks;
    while (remaining.length) {
      let result = layout(remaining, height - 6);
      if (!result) return false;
      // Balance the last page without changing the preceding page boundaries.
      if (!result.queue.length) {
        let low = 0,
          high = height - 6;
        while (high - low > 2) {
          const middle = (low + high) / 2;
          const trial = layout(remaining, middle);
          if (budget <= 0) return false;
          if (trial && !trial.queue.length) {
            result = trial;
            high = middle;
          } else low = middle;
        }
      }
      const page = part.cloneNode(false) as HTMLElement;
      if (output.childElementCount) page.style.breakBefore = "page";
      result.columns.forEach((nodes, i) => {
        if (i) {
          const divider = document.createElement("hr");
          divider.dataset.columnBreak = "1";
          page.append(divider);
        }
        page.append(...nodes);
      });
      placeTracks(page, tracks);
      output.append(page);
      remaining = result.queue;
    }
    if (output.textContent !== part.textContent) return false;
    part.replaceWith(output);
    return true;
  } finally {
    probe.remove();
  }
}
