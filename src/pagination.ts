import { measuringSections, sectionMargins } from "./sectionPdf";
import { sectionFields, marginContent, openingMargins } from "./folio";
import { folioStart, folioFormat, printNumber, firstIncrement } from "./folio";
import { flowColumns } from "./columnFlow";
import { columnLayout, placeTracks, tracks } from "./writerColumns";
import { useLayoutEffect } from "react";
// Word stores the binding allowance separately from its four margins.
// Apply it once, then swap the inside and outside edges on verso pages.
function edgePixels(data, section?, even = false) {
  const ds = section?.dataset;
  const mm = Math.min(45, Math.max(5, Number(ds?.margin) || 18));
  function sectionValue(side, fallback) {
    const v = Number(ds?.["twips" + side]);
    return Number.isInteger(v) && v >= 0 && v <= 14400 ? v / 15 : fallback;
  }
  const values = ["top", "right", "bottom", "left"].map((side) =>
    ds
      ? sectionValue(side, (mm * 96) / 25.4)
      : Number(data.insets?.[side] ?? data.margin),
  );
  const gutter = ds
    ? sectionValue("gutter", 0)
    : Number(data.gutterTwips ?? 0) / 15;
  values[data.gutterAtTop && !data.mirrorMargins ? 0 : 3] += gutter;
  if (even && data.mirrorMargins)
    [values[1], values[3]] = [values[3], values[1]];
  return values;
}
export function columnRoom(data, section?: HTMLElement) {
  const sheet = section?.dataset.paper || data.paper;
  const landscape = section ? section.dataset.land === "true" : data.landscape;
  const width =
    sheet === "Letter"
      ? landscape
        ? 15840
        : 12240
      : landscape
        ? 16838
        : 11906;
  const [, right, , left] = edgePixels(data, section);
  return width - Math.round(right * 15) - Math.round(left * 15);
}
export function pageInsets(data, section?, even = false) {
  return edgePixels(data, section, even)
    .map((n) => n + "px")
    .join(" ");
}
export function mirrorRule(data, name = "", section?) {
  return data.mirrorMargins
    ? "@page " + name + ":left{margin:" + pageInsets(data, section, true) + ";}"
    : "";
}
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
      if (
        !root ||
        (!measuringSections() &&
          !(data.columns > 1) &&
          !root.querySelector(
            ":scope > hr[data-section],:scope > hr[data-column-break]",
          ))
      )
        return;
      copy = root.cloneNode(false);
      copy.removeAttribute("contenteditable");
      copy.classList.add("printManuscript");
      copy.style.columnCount = "auto";
      style = document.createElement("style");
      let part = document.createElement("section"),
        id = 0,
        last = "";
      let widths = tracks(data.columnTracks, data.columns);
      let physical: HTMLElement | undefined;
      let continuous = false;
      let fields = data;
      let counter = "page",
        format = data.pageFormat;
      const chapters = [
        {
          part,
          fields,
          name: last,
          parity: "",
          size:
            (data.paper === "Letter" ? "Letter" : "A4") +
            (data.landscape ? " landscape" : " portrait"),
          restart: folioStart(data.pageStart) ?? 1,
          format,
        },
      ];
      const seeds: string[] = [];
      function finish() {
        if (widths && !continuous && !part.querySelector("hr")) {
          const letter = (physical?.dataset.paper || data.paper) === "Letter";
          const landscape = physical
            ? physical.dataset.land === "true"
            : data.landscape;
          const sheetHeight = letter
            ? landscape
              ? 12240
              : 15840
            : landscape
              ? 11906
              : 16838;
          const [top, , bottom] = edgePixels(data, physical);
          if (
            flowColumns(
              root,
              part,
              widths,
              columnRoom(data, physical) / 15,
              sheetHeight / 15 - top - bottom,
            )
          )
            return;
        }
        placeTracks(part, widths);
      }
      Object.assign(part.style, columnLayout(data));
      copy.append(part);
      for (const node of root.childNodes) {
        if (node.nodeType !== 1 || !node.matches("hr[data-section]")) {
          // Chromium can consume a forced page break as a column boundary.
          // Restart the column container on the next physical sheet instead.
          const child = node.cloneNode(true);
          if (
            node instanceof HTMLElement &&
            part.style.columnCount === "auto" &&
            node.matches("hr[data-column-break]")
          )
            child.style.breakAfter = "page";
          if (
            part.style.columnCount !== "auto" &&
            node instanceof HTMLElement
          ) {
            const manual = node.matches("hr[data-break]");
            if (
              manual ||
              (node.style.breakBefore === "page" && part.childNodes.length)
            ) {
              if (!part.childNodes.length)
                part.append(document.createElement("br"));
              const next = part.cloneNode(false) as HTMLElement;
              finish();
              part = next;
              part.style.breakBefore = "page";
              copy.append(part);
              if (manual) continue;
              child.style.breakBefore = "auto";
            }
          }
          part.append(child);
          continue;
        }
        finish();
        widths = tracks(node.dataset.coltracks, +node.dataset.cols);
        const { land, section } = node.dataset;
        part = document.createElement("section");
        fields = sectionFields(fields, node.dataset);
        continuous = section === "Continuous";
        if (!continuous) {
          physical = node;
          last = "omegaSection" + ++id;
          const paper =
            (node.dataset.paper || data.paper) === "Letter" ? "Letter" : "A4";

          const restart = folioStart(node.dataset.restart);
          if (restart != null) {
            counter = "omegaNumber" + id;
            seeds.push(counter + " " + (restart - 1));
          }
          format = folioFormat(node.dataset.numberFormat) ?? format;
          const size = paper + (land === "true" ? " landscape" : " portrait");
          chapters.push({
            part,
            fields,
            name: last,
            restart,
            format,
            size,
            parity: section,
          });
          const leaf = "omegaLeaf" + id;
          const increments = [counter === "page" ? "" : counter + " 1"];
          if (fields.titlePage) {
            seeds.push(leaf + " 0");
            increments.push(leaf + " 1");
          }
          const increment = increments.some(Boolean)
            ? "counter-increment: page 1 " + increments.join(" ") + ";"
            : "";
          function margins(even: boolean) {
            if (fields.titlePage) {
              const opening = openingMargins(
                fields,
                leaf,
                even,
                counter,
                format,
                restart,
              );
              return opening;
            }
            return {
              rules: "",
              content:
                marginContent(fields, even) +
                "@bottom-right{content:" +
                printNumber(fields, counter, format, even) +
                ";}",
            };
          }
          const odd = margins(false),
            even = data.evenAndOddHeaders ? margins(true) : null;
          style.textContent += odd.rules + (even?.rules ?? "");
          style.textContent +=
            "@page " +
            last +
            " {size:" +
            size +
            "; margin:" +
            pageInsets(data, node) +
            ";" +
            increment +
            odd.content +
            "}" +
            mirrorRule(data, last, node) +
            (even ? "@page " + last + ":left{" + even.content + "}" : "");
          part.style.breakBefore = measuringSections()
            ? "page"
            : section === "Odd page"
              ? "right"
              : section === "Even page"
                ? "left"
                : "page";
        }
        if (last) part.style.page = last;
        Object.assign(part.style, columnLayout(data, node));
        copy.append(part);
      }
      finish();
      if (seeds.length)
        style.textContent += firstIncrement({ ...data, numbers: true }, seeds);
      if (measuringSections()) {
        style.textContent += firstIncrement(
          { numbers: true, pageStart: 1 },
          seeds,
        );
        style.textContent += sectionMargins(root, chapters);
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
