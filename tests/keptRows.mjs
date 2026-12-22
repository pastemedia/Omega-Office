import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { PDFDocument } from "pdf-lib";
import JSZip from "jszip";
import {
  Document,
  Paragraph,
  Packer,
  Table,
  TableRow,
  TableCell,
  TextRun,
  HeightRule,
  WidthType,
} from "docx";
export async function keptRows(p, dir, native) {
  const file = path.join(dir, "Register source.docx"),
    out = path.join(dir, "Production register.docx");
  const checks = [
    "Confirm the trim size against the job ticket.",
    "Check that the bleed extends beyond every cut edge.",
    "Inspect small type and reverse lettering at actual size.",
    "Compare brand colors with the approved swatches.",
    "Look for missing fonts and substituted glyphs.",
    "Verify image resolution at the final print size.",
    "Review overprint and knockout settings.",
    "Confirm that the artwork clears the binding edge.",
    "Check page order against the approved dummy.",
    "Inspect fine lines for breaks or uneven weight.",
    "Record the proof number and reviewer initials.",
  ];
  const entries = Array.from(
    { length: 44 },
    (_, i) =>
      "Check " +
      String(i + 1).padStart(2, "0") +
      " · " +
      ["Cover", "Front matter", "Body", "Appendix"][
        Math.floor(i / checks.length)
      ] +
      " — " +
      checks[i % checks.length],
  );
  const cell = (text, bold = false) =>
    new TableCell({
      children: [new Paragraph({ children: [new TextRun({ text, bold })] })],
    });
  const table = new Table({
    width: { type: WidthType.PERCENTAGE, size: 100 },
    rows: [
      new TableRow({
        height: { value: 487, rule: HeightRule.EXACT },
        children: [cell("STUDIO", true), cell("PRODUCTION REGISTER", true)],
      }),
      new TableRow({
        height: { value: 445, rule: HeightRule.ATLEAST },
        children: [cell("Stage", true), cell("Inspection notes", true)],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          cell("Proofing"),
          new TableCell({
            children: entries.map(
              (text) => new Paragraph({ text, keepLines: true }),
            ),
          }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [cell("Dispatch"), cell("Ready for collection")],
      }),
    ],
  });
  fs.writeFileSync(
    file,
    await Packer.toBuffer(new Document({ sections: [{ children: [table] }] })),
  );
  const open = (f) => p.locator("main>input").setInputFiles(f);
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const home = () => p.getByTitle("Home", { exact: true }).click();
  const rows = p.locator(".page table tr");
  const heads = p.locator(".page table thead tr");
  await open(file);
  await rows.nth(1).locator("td,th").first().click();
  await click("Table tools");
  await click("Repeat through this row");
  assert.equal(await heads.count(), 2);
  await click("Table tools");
  await click("Book layout");
  await p.waitForFunction(
    () =>
      document.querySelector(".book .primary")?.disabled === false ||
      document
        .querySelector(".book .tools small")
        ?.textContent.includes("Error"),
  );
  assert.equal(
    await p.locator(".book .primary").isDisabled(),
    false,
    await p.locator(".book .tools small").innerText(),
  );
  const leaves = await p.locator(".leaf .typeset").evaluateAll((nodes) =>
    nodes.map((n) => ({
      divider: n
        .querySelector("thead tr > :first-child")
        .getBoundingClientRect().width,
      header: Array.from(n.querySelectorAll("thead tr"), (r) => r.textContent),
      notes: Array.from(
        n.querySelectorAll("tbody tr td:last-child p"),
        (r) => r.textContent,
      ).filter(Boolean),
      text: n.querySelector("tbody")?.textContent,
      fits:
        n.scrollHeight <= n.clientHeight + 1 &&
        n.scrollWidth <= n.clientWidth + 1,
    })),
  );
  assert.ok(leaves.length > 1);
  const wrapped = await p
    .locator(".leaf .typeset tr > :first-child p")
    .evaluateAll((nodes) =>
      nodes
        .filter((n) => {
          const range = document.createRange();
          range.selectNodeContents(n);
          return (
            new Set(
              Array.from(range.getClientRects(), (r) => Math.round(r.top)),
            ).size > 1
          );
        })
        .map((n) => n.textContent),
    );
  assert.deepEqual(wrapped, []);
  for (const page of leaves) {
    assert.ok(
      Math.abs(page.divider - leaves[0].divider) < 1,
      JSON.stringify(leaves.map((l) => l.divider)),
    );
    assert.deepEqual(page.header, [
      "STUDIOPRODUCTION REGISTER",
      "StageInspection notes",
    ]);
    assert.ok(page.fits && page.text);
  }
  assert.deepEqual(
    leaves.flatMap((v) => v.notes),
    [...entries, "Ready for collection"],
  );
  assert.equal(leaves.filter((v) => v.text.includes("Proofing")).length, 1);
  assert.match(leaves.at(-1).text, /DispatchReady for collection/);
  assert.ok(await p.locator(".typeset tr[data-relaxed-keep]").count());
  const pdf = native
    ? new Uint8Array(
        await p.evaluate(async () =>
          Array.from(await window.office.printBytes()),
        ),
      )
    : await p.pdf({ preferCSSPageSize: true, printBackground: true });
  assert.equal((await PDFDocument.load(pdf)).getPageCount(), leaves.length);
  fs.writeFileSync(path.join(dir, "Production register.pdf"), pdf);
  await click("← Editor");
  assert.equal(await rows.count(), 4);
  assert.equal(await rows.nth(2).getAttribute("data-keep-row"), "yes");
  await p.getByLabel("Project name").fill("Production register");
  const dl = native ? null : p.waitForEvent("download");
  await click("Export");
  await click("DOCX");
  if (dl) await (await dl).saveAs(out);
  for (let i = 0; i < 100 && !fs.existsSync(out); i++) await delay(100);
  const z = await JSZip.loadAsync(fs.readFileSync(out));
  const xml = await z.file("word/document.xml").async("string");
  assert.equal(xml.match(/<w:tr>/g)?.length, 4);
  assert.match(xml, /<w:trHeight[^>]*w:val="487"[^>]*>/);
  assert.match(xml, /<w:trHeight[^>]*w:hRule="exact"/);
  assert.match(xml, /<w:trHeight[^>]*w:val="445"/);
  await home();
  await open(out);
  await heads.nth(1).waitFor();
  assert.equal(await heads.count(), 2);
  assert.equal(await rows.nth(2).getAttribute("data-keep-row"), "yes");
  await rows.nth(2).locator("td").first().click();
  await click("Table tools");
  await click("Clear repeating headers");
  assert.equal(await heads.count(), 0);
  assert.equal(await rows.count(), 4);
  assert.match(await rows.first().innerText(), /STUDIO/);
  await home();
  console.log(
    "Repeated two header rows, kept 44 paragraphs, oversized row fallback, DOCX heights and " +
      leaves.length +
      " PDF pages passed",
  );
}
