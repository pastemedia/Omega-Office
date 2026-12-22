export function hasTwoLines(node: HTMLElement) {
  const range = document.createRange();
  // Element rectangles can span the whole paragraph, especially inside
  // cells. Only measure rendered text fragments when counting lines.
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  let bottom: number | undefined;
  while (walker.nextNode()) {
    range.selectNodeContents(walker.currentNode);
    for (const rect of range.getClientRects()) {
      if (!rect.width || !rect.height) continue;
      if (bottom === undefined) bottom = rect.bottom;
      else if (rect.top >= bottom - 1) return true;
    }
  }
  return false;
}
function divideAt(node, point, n) {
  const range = document.createRange();
  range.selectNodeContents(node);
  const part = (first) => {
    if (first) range.setEnd(point, n);
    else {
      range.selectNodeContents(node);
      range.setStart(point, n);
    }
    const el = node.cloneNode(false);
    el.append(range.cloneContents());
    if (first) el.style.marginBottom = "0";
    else {
      el.style.marginTop = "0";
      el.style.textIndent = "0";
    }
    return el;
  };
  return [part(true), part(false)];
}
// Build offsets across formatting runs. One position represents an inline
// object, so a page boundary never bisects a picture or a note reference.
export function inlineContent(cell: HTMLElement) {
  const runs: { node: Node; start: number }[] = [];
  const markers = new Set<number>();
  const keeps: [number, number][] = [];
  let text = "";
  function visit(node: Node) {
    const atomic =
      node instanceof Element &&
      node.matches(
        'img,br,sup,[data-math],[data-ref],[contenteditable="false"]',
      );
    if (atomic || node.nodeType === Node.TEXT_NODE) {
      if (!atomic && !node.textContent) return;
      if (node.nodeName === "SUP") markers.add(text.length);
      runs.push({ node, start: text.length });
      text += atomic
        ? node.nodeName === "BR"
          ? "\n"
          : "\uFFFC"
        : node.textContent;
    } else {
      const start = text.length;
      node.childNodes.forEach(visit);
      if (
        node instanceof HTMLElement &&
        node.parentNode === cell &&
        text.length > start
      ) {
        if (node.style.breakInside === "avoid")
          keeps.push([start + 1, text.length]);
        if (node.style.breakAfter === "avoid")
          keeps.push([text.length, text.length + 1]);
      }
    }
  }
  cell.childNodes.forEach(visit);
  function split(offset: number) {
    // Start the second piece at the next run when the cut falls between
    // paragraphs. Lift to the block edge to avoid cloning empty paragraphs.
    let lo = 0,
      hi = runs.length - 1;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (runs[mid].start <= offset) lo = mid;
      else hi = mid - 1;
    }
    const run = runs[lo];
    let point = run.node;
    const boundary = document.createRange();
    if (offset === run.start) {
      while (point.parentNode !== cell && !point.previousSibling)
        point = point.parentNode;
      boundary.setStartBefore(point);
    } else boundary.setStart(point, offset - run.start);
    return divideAt(cell, boundary.startContainer, boundary.startOffset);
  }
  return { text, split, markers, keeps };
}
