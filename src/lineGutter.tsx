import React from "react";

// Keep the line labels outside the editable subtree and exported manuscript.
export function LineGutter({ el, html, zoom }) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const page = el.current,
      stage = page.parentElement,
      host = ref.current;
    let frame = 0;
    function measure() {
      const box = stage.getBoundingClientRect(),
        r = page.getBoundingClientRect();
      const range = document.createRange();
      const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
      const labels = document.createDocumentFragment();
      let previous = -Infinity,
        count = 0;
      while (walker.nextNode() && count < 5000) {
        if (
          !walker.currentNode.textContent.trim() ||
          walker.currentNode.parentElement.closest("table,sup")
        )
          continue;
        range.selectNodeContents(walker.currentNode);
        for (const rect of range.getClientRects()) {
          if (!rect.width || !rect.height || rect.height > 96 * zoom) continue;
          const center = rect.top + rect.height / 2;
          if (Math.abs(center - previous) < rect.height * 0.55) continue;
          previous = center;
          const mark = document.createElement("span");
          mark.textContent = String(++count);
          mark.style.top = center - box.top + stage.scrollTop + "px";
          labels.append(mark);
          if (count === 5000) break;
        }
      }
      host.style.left =
        r.left -
        box.left +
        stage.scrollLeft +
        Math.max(
          1,
          parseFloat(getComputedStyle(page).paddingLeft) * zoom - 40,
        ) +
        "px";
      host.replaceChildren(labels);
    }
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(page);
    observer.observe(stage);
    schedule();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [el, html, zoom]);
  return <div className="wxGutter" aria-hidden="true" ref={ref} />;
}
