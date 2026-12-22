import { cssString, folioLabel, folioText } from "./folio";

type Chapter = {
  part: HTMLElement;
  fields: Record<string, any>;
  restart?: number;
  format: string;
  name: string;
};

interface Pass {
  prefix: string;
  source?: string;
  sections?: number;
  lengths?: number[];
  applied?: boolean;
}

let pass: Pass | undefined;
export const measuringSections = () => !!pass;
const failure =
  "Could not confirm section pagination. Retry Export PDF or use Book layout.";

export function needsSectionPdf(data) {
  return (
    data.sectionCount ||
    data.firstSectionCount ||
    data.evenSectionCount ||
    /data-(?:first-|even-)?section-count="true"/i.test(data.html)
  );
}

// Only the transient measurement print gets anchors. Chromium places these
// links in the PDF page annotation list, even for mixed paper sizes.
export function sectionMargins(root: HTMLElement, chapters: Chapter[]) {
  if (!pass) return "";
  const { lengths, prefix } = pass;
  const source = root.innerHTML + JSON.stringify(chapters[0].fields);
  if (!lengths) {
    pass.source = source;
    pass.sections = chapters.length;
    chapters.forEach(({ part }, i) => {
      if (!i) return;
      const anchor = document.createElement("a");
      anchor.href = prefix + i;
      anchor.textContent = ".";
      anchor.style.cssText =
        "position:absolute;display:block;font:2px/2px sans-serif;width:3px;height:3px";
      part.prepend(anchor);
    });
    return "";
  }
  if (pass.source !== source || lengths.length !== chapters.length) return "";
  const total = lengths.reduce((a, b) => a + b, 0);
  const labels: string[] = [];
  let number = 1;
  chapters.forEach(({ fields, format, restart }, i) => {
    number = restart ?? number;
    for (let j = 0; j < lengths[i]; j++) {
      const variant =
        j === 0 && fields.titlePage
          ? "first"
          : fields.evenAndOddHeaders && labels.length % 2
            ? "even"
            : "";
      const field = (key: string) =>
        fields[variant ? variant + key : key[0].toLowerCase() + key.slice(1)];
      const label = folioLabel(
        folioText(number++, format),
        field("Numbers"),
        field("PageCount"),
        field("SectionCount"),
        lengths[i],
        total,
      );
      labels.push('"' + cssString(label || "\u200b") + '"');
    }
  });
  // The underlying page counter advances once per sheet, independently of
  // section restarts. The printed labels already include each local offset.
  const margin = "{@bottom-right{content:counter(page,omegaPdfLabels)}}";
  pass.applied = true;
  return (
    "@counter-style omegaPdfLabels{system:fixed 1;symbols:" +
    labels.join(" ") +
    ';suffix:""}' +
    chapters
      .map(
        ({ name }) =>
          "@page " + name + margin + "@page " + name + ":left" + margin,
      )
      .join("") +
    "@page :first" +
    margin
  );
}

export async function sectionPdf(render: () => Promise<Uint8Array>) {
  if (pass) throw Error("A PDF export is already in progress.");
  pass = { prefix: "https://" + crypto.randomUUID() + ".invalid/" };
  try {
    const { PDFDocument, PDFDict, PDFName, PDFString, PDFHexString } =
      await import("pdf-lib");
    const probe = await PDFDocument.load(await render());
    if (!pass.sections) throw Error(failure);
    const pages = probe.getPages();
    const starts = Array<number>(pass.sections).fill(-1);
    starts[0] = 0;
    for (const [page, sheet] of pages.entries()) {
      for (const ref of sheet.node.Annots()?.asArray() ?? []) {
        const annot = probe.context.lookup(ref);
        if (!(annot instanceof PDFDict)) continue;
        const action = annot.lookup(PDFName.of("A"));
        if (!(action instanceof PDFDict)) continue;
        const uri = action.lookup(PDFName.of("URI"));
        if (!(uri instanceof PDFString || uri instanceof PDFHexString))
          continue;
        const url = uri.decodeText();
        if (!url.startsWith(pass.prefix)) continue;
        const i = Number(url.slice(pass.prefix.length));
        if (
          !Number.isInteger(i) ||
          i < 1 ||
          i >= starts.length ||
          (starts[i] !== -1 && starts[i] !== page)
        )
          throw Error(failure);
        starts[i] = page;
      }
    }
    pass.lengths = starts.map(
      (start, i) => (starts[i + 1] ?? pages.length) - start,
    );
    if (pass.lengths.some((n) => n <= 0)) throw Error(failure);
    const bytes = await render();
    if (
      !pass.applied ||
      (await PDFDocument.load(bytes)).getPageCount() !== pages.length
    )
      throw Error(failure);
    return bytes;
  } finally {
    pass = undefined;
  }
}
