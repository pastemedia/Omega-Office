import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
import JSZip from "jszip";
import { Document, Paragraph, Packer, Table, TableRow, TableCell } from "docx";
export async function writerTools(p, dir, native) {
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const field = (t) => p.getByLabel(t, { exact: true });
  const input = path.join(dir, "Studio.docx");
  const book = new Document({
    sections: [
      {
        children: [
          new Paragraph("Editorial test"),
          new Paragraph("Details"),
          new Table({
            rows: ["12", "18", "Cell"].map(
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
  fs.writeFileSync(input, await Packer.toBuffer(book));
  await p.locator("main>input").setInputFiles(input);
  const first = p.locator(".page p").first();
  await first.click();
  await click("Book layout");
  await click("Edit pages");
  await p.locator(".typeset [contenteditable]").first().fill("Revised heading");
  await click("Finish editing");
  await click("← Editor");
  assert.equal(await first.textContent(), "Revised heading");
  if (!native) {
    await click("Word tools");
    await click("Revisions");
    const result = p.waitForEvent("download");
    await field("Preserve original DOCX").setInputFiles(input);
    const copy = path.join(dir, "Preserved.docx");
    await (await result).saveAs(copy);
    const original = await JSZip.loadAsync(fs.readFileSync(input)),
      changed = await JSZip.loadAsync(fs.readFileSync(copy));
    for (const key of Object.keys(original.files))
      if (!original.files[key].dir && key !== "word/document.xml")
        assert.deepEqual(
          await changed.file(key).async("nodebuffer"),
          await original.file(key).async("nodebuffer"),
        );
    assert.match(
      await changed.file("word/document.xml").async("string"),
      /Revised heading/,
    );
    await click("Word tools");
  }
  await first.click();
  await click("Typography & styles");
  await click("Linked styles");
  await field("Linked style name").fill("Feature");
  await click("Save linked style");
  await field("Based on").selectOption({ label: "Feature" });
  await field("Linked style name").fill("Feature 2");
  await click("Save linked style");
  await click("Apply Feature 2 · paragraph");
  assert.ok(await first.getAttribute("data-named-style"));
  await click("Review");
  await click("Track changes");
  await p.locator(".page td").last().click();
  await click("Table tools");
  await click("Sum above");
  assert.equal(await p.locator(".page td").last().textContent(), "30");
  await p
    .locator(".page td")
    .first()
    .evaluate((cell) => {
      cell.textContent = "32";
      cell
        .closest(".page")
        .dispatchEvent(new InputEvent("input", { bubbles: true }));
    });
  assert.equal(await p.locator(".page td").last().textContent(), "50");
  await click("Table tools");
  await p
    .locator(".review summary")
    .filter({ hasText: "Compare blocks" })
    .click();
  await click("Reject block");
  assert.equal((await p.locator(".page td").last().innerText()).trim(), "Cell");
  await click("Accept all");
  await click("Review");
  await p.locator(".page td").last().click();
  await click("Table tools");
  await click("Average above");
  await click("Table tools");
  if (!native) {
    const result = p.waitForEvent("download");
    await click("Export");
    await click("DOCX");
    const copy = path.join(dir, "Styles.docx");
    await (await result).saveAs(copy);
    const saved = await JSZip.loadAsync(fs.readFileSync(copy));
    assert.match(
      await saved.file("word/styles.xml").async("string"),
      /Feature 2/,
    );
    assert.match(
      await saved.file("word/document.xml").async("string"),
      /AVERAGE\(ABOVE\)/,
    );
  }
  console.log(
    "Linked style inheritance, block rejection and recalculating table fields passed",
  );
  await p.getByTitle("Home", { exact: true }).click();
}
