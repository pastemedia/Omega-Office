import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import Excel from "exceljs";
import { setTimeout as delay } from "node:timers/promises";
export async function pressSummary(p, dir, native) {
  const label = (k) => p.getByLabel(k, { exact: true });
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const title = (k) => p.getByTitle(k, { exact: true }).first().click();
  const file = path.join(dir, "New press.omega");
  fs.writeFileSync(
    file,
    JSON.stringify({
      name: "New press",
      type: 1,
      data: [
        {
          name: "Orders",
          cells: {},
          styles: {},
          widths: [22, 14, 18, 6, 25, 16],
          chart: "",
        },
      ],
    }),
  );
  await p.locator("main>input").setInputFiles(file);
  await p.locator(".srTabs nav").getByText("Formulas", { exact: true }).click();
  await click("VBA worksheet macros");
  const code = label("VBA source");
  await code.fill(
    "For i = 1 To 63\nCells(i,1).Value = WorksheetFunction.Round(i / 3, 2)\nNext i",
  );
  await click("Preview macro");
  await p.getByText("63 cells targeted", { exact: true }).waitFor();
  await click("Next changes");
  await click("Next changes");
  await p
    .locator("small")
    .filter({ hasText: /A63 .*→ 21/ })
    .first()
    .waitFor();
  await click("Previous changes");
  await click("Discard preview");
  assert.equal(await label("A1").inputValue(), "");
  await label("Import VBA source").setInputFiles(
    path.resolve("docs/PressSummary.bas"),
  );
  await p.waitForFunction(() =>
    document
      .querySelector('[aria-label="VBA source"]')
      ?.value.includes("Printed books"),
  );
  await click("Preview macro");
  await p.getByText("25 cells targeted", { exact: true }).waitFor();
  assert.equal(await label("F1").inputValue(), "");
  await click("Apply macro");
  const expected = [450, 3, 200, 216.67, "Books"];
  for (const [i, v] of expected.entries())
    assert.equal(await label("F" + (i + 1)).inputValue(), String(v));
  await title("Undo");
  assert.equal(await label("F1").inputValue(), "");
  await title("Redo");
  assert.equal(await label("F1").inputValue(), "450");
  await code.fill(
    'Range("F1").Value = 90\nRange("F2").Value = WorksheetFunction.Match("missing",Range("A2:A5"),0)',
  );
  await click("Preview macro");
  await p
    .getByText(/worksheetfunction.match returned #N\/A/i)
    .first()
    .waitFor();
  assert.equal(await label("F1").inputValue(), "450");
  await p.locator(".toast").click();
  await label("Project name").fill("Press summary");
  const dest = path.join(dir, "Press summary.xlsx");
  await click("Export");
  const download = native ? null : p.waitForEvent("download");
  await click("XLSX");
  if (download) await (await download).saveAs(dest);
  for (let t = 0; t < 120 && !fs.existsSync(dest); t++) await delay(100);
  const wb = new Excel.Workbook();
  await wb.xlsx.readFile(dest);
  const sheet = wb.getWorksheet("Orders");
  assert.equal(sheet.getCell("A1").font.bold, true);
  for (const [i, v] of expected.entries())
    assert.equal(sheet.getCell("F" + (i + 1)).value, v);
  await title("Home");
  console.log(
    "PressSummary.bas VBA import, preview pages, discard, apply, undo, rollback and XLSX results passed",
  );
}
