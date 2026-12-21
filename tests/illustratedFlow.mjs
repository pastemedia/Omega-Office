import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import {
  Document,
  Paragraph,
  TextRun,
  ImageRun,
  FootnoteReferenceRun,
  Packer,
  Table,
  TableRow,
  TableCell,
} from "docx";

export async function illustratedFlow(p, dir, native = false) {
  const tokens = Array.from(
    { length: 600 },
    (_, i) => "part" + String(i + 1).padStart(3, "0"),
  );
  const picture = () =>
    new ImageRun({
      type: "png",
      data: fs.readFileSync("public/icons/Writer128.png"),
      transformation: { width: 64, height: 64 },
    });
  const runs = [];
  for (let i = 0; i < 30; i++) {
    if ([3, 13, 23].includes(i)) runs.push(picture());
    runs.push(
      new TextRun({
        text: tokens.slice(i * 20, i * 20 + 20).join(" "),
        bold: i % 2 === 0,
        ...(i ? { break: 1 } : {}),
      }),
    );
    if (i === 10) runs.push(new FootnoteReferenceRun(1));
  }
  const source = new Document({
    footnotes: { 1: { children: [new Paragraph("Source for part 220")] } },
    sections: [
      {
        children: [
          new Paragraph("Field manual"),
          new Paragraph({ text: "Illustrated instructions", keepNext: true }),
          new Paragraph({ children: runs, widowControl: true }),
          new Paragraph({ text: "Checklist", keepNext: true }),
          new Table({
            rows: ["Review", "Complete"].map(
              (text) =>
                new TableRow({
                  children: [
                    new TableCell({ children: [new Paragraph(text)] }),
                  ],
                }),
            ),
          }),
        ],
      },
    ],
  });
  const doc = path.join(dir, "FieldManual.docx");
  fs.writeFileSync(doc, await Packer.toBuffer(source));
  await p.locator("main>input").setInputFiles(doc);
  await p.getByText("Field manual", { exact: true }).first().click();
  const original = p.locator(".page p").filter({ hasText: "part001" }).first();
  assert.equal(await original.locator("img").count(), 3);
  const breaks = await original.locator("br").count();
  assert.ok(breaks >= 29);
  await p.getByText("Book layout", { exact: true }).click();
  await p.waitForFunction(
    () =>
      document.querySelector(".book .primary")?.disabled === false ||
      document.body.innerText.includes("Oversized block"),
  );
  assert.doesNotMatch(
    await p
      .locator("body")
      .innerText()
      .then((t) => t.match(/Oversized block.*/)?.[0] || ""),
    /Oversized block/,
  );
  const pages = await p.locator(".leaf .typeset").evaluateAll((nodes) =>
    nodes.map((n) => ({
      text: n.textContent,
      fits:
        n.scrollHeight <= n.clientHeight + 1 &&
        n.scrollWidth <= n.clientWidth + 1,
      pictures: n.querySelectorAll("img").length,
      breaks: n.querySelectorAll("br").length,
      refs: n.querySelectorAll("sup[data-note]").length,
      foot: n.nextElementSibling.textContent,
    })),
  );
  const ends = pages.map((page) => page.text.match(/part\d{3}/g)?.at(-1));
  console.log("Book leaf endings", ends.join(","));
  assert.deepEqual(ends, ["part160", "part336", "part520", "part600"]);
  const fonts = await p.evaluate(() => ({
    body: getComputedStyle(document.querySelector(".leaf .typeset")).fontFamily,
    running: getComputedStyle(document.querySelector(".leaf .running"))
      .fontFamily,
    loaded: [...document.fonts]
      .filter((f) => f.status === "loaded")
      .map((f) => f.family.replace(/['"]/g, "")),
  }));
  assert.ok(fonts.body.startsWith("Tinos"), fonts.body);
  assert.ok(fonts.running.startsWith("Arimo"), fonts.running);
  for (const font of ["Tinos", "Arimo"])
    assert.ok(fonts.loaded.includes(font), font);
  assert.ok(pages.length > 2);
  assert.match(pages[0].text, /Field manualIllustrated instructionspart001/);
  assert.ok(pages.every((v) => v.fits && v.text.length > 0));
  assert.deepEqual(
    pages.flatMap((v) => v.text.match(/part\d{3}/g) || []),
    tokens,
  );
  for (const [k, count] of Object.entries({ pictures: 3, breaks, refs: 1 }))
    assert.equal(
      pages.reduce((n, v) => n + v[k], 0),
      count,
      k,
    );
  assert.ok(
    pages.every(
      (v) =>
        v.foot.includes("Source for part 220") === !!v.refs &&
        !!v.refs === v.text.includes("part220"),
    ),
  );
  assert.match(pages.at(-1).text, /ChecklistReviewComplete$/);
  const pdf = native
    ? new Uint8Array(
        await p.evaluate(async () =>
          Array.from(await window.office.printBytes()),
        ),
      )
    : await p.pdf({ preferCSSPageSize: true, printBackground: true });
  fs.writeFileSync(path.join(dir, "FieldManual.pdf"), pdf);
  assert.equal((await PDFDocument.load(pdf)).getPageCount(), pages.length);
  console.log(
    "Illustrated paragraph, heading, note and table pagination passed",
    pages.length,
  );
  await p.getByText("← Editor", { exact: true }).click();
  assert.equal(await original.locator("img").count(), 3);
  await p.getByTitle("Home", { exact: true }).click();
}
