import { useLayoutEffect } from "react";
// Isolate print layout from the live contenteditable and the user's selection.
export function usePrintSections(el, data, book) {
  useLayoutEffect(() => {
    if (book) return;
    let copy, style;
    function clear() {
      copy?.remove();
      style?.remove();
      el.current?.classList.remove("screenManuscript");
    }
    function print() {
      clear();
      const root = el.current;
      if (!root?.querySelector(":scope > hr[data-section]")) return;
      copy = root.cloneNode(false);
      copy.removeAttribute("contenteditable");
      copy.classList.add("printManuscript");
      copy.style.columnCount = "auto";
      style = document.createElement("style");
      let part = document.createElement("section"),
        id = 0,
        last = "";
      part.style.columnCount = String(data.columns || 1);
      copy.append(part);
      for (const node of root.childNodes) {
        if (node.nodeType !== 1 || !node.matches("hr[data-section]")) {
          part.append(node.cloneNode(true));
          continue;
        }
        const { land, margin, cols, section } = node.dataset;
        part = document.createElement("section");
        if (section !== "Continuous") {
          last = "omegaSection" + ++id;
          const paper =
            (node.dataset.paper || data.paper) === "Letter" ? "Letter" : "A4";
          const mm = Math.min(45, Math.max(5, Number(margin) || 18));
          style.textContent +=
            "@page " +
            last +
            " {size:" +
            paper +
            (land === "true" ? " landscape" : " portrait") +
            "; margin:" +
            ["top", "right", "bottom", "left"]
              .map((k) => {
                const v = Number(node.dataset["twips" + k]);
                return Number.isInteger(v) && v >= 0 && v <= 14400
                  ? v / 20 + "pt"
                  : mm + "mm";
              })
              .join(" ") +
            ";}";
          part.style.breakBefore =
            section === "Odd page"
              ? "right"
              : section === "Even page"
                ? "left"
                : "page";
        }
        if (last) part.style.page = last;
        part.style.columnCount = String([1, 2, 3].includes(+cols) ? +cols : 1);
        part.style.columnGap = "26px";
        copy.append(part);
      }
      root.classList.add("screenManuscript");
      // Append after the default Writer @page declaration in the body.
      document.body.append(style);
      root.after(copy);
    }
    window.addEventListener("beforeprint", print);
    window.addEventListener("afterprint", clear);
    return () => {
      clear();
      window.removeEventListener("beforeprint", print);
      window.removeEventListener("afterprint", clear);
    };
  }, [el, data, book]);
}
