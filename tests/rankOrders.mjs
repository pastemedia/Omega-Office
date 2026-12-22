import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import Excel from "exceljs";
import { setTimeout as delay } from "node:timers/promises";
export async function rankOrders(p, dir, native) {
  const label = (k) => p.getByLabel(k, { exact: true });
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const title = (k) => p.getByTitle(k, { exact: true }).first().click();
  const file = path.join(dir, "New orders.omega");
  fs.writeFileSync(
    file,
    JSON.stringify({
      name: "New orders",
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
  await label("Import VBA source").setInputFiles(
    path.resolve("docs/RankOrders.bas"),
  );
  await p.waitForFunction(() =>
    document
      .querySelector('[aria-label="VBA source"]')
      ?.value.includes("Total copies"),
  );
  await click("Preview macro");
  await p.getByText("30 cells targeted", { exact: true }).waitFor();
  assert.equal(await label("F1").inputValue(), "");
  await click("Apply macro");

  assert.equal(await label("A2").inputValue(), "Elm");
  assert.equal(await label("C5").inputValue(), "400");
  assert.equal(await label("D5").inputValue(), "800");
  assert.equal(await label("A7").inputValue(), "");
  await title("Undo");
  assert.equal(await label("A2").inputValue(), "");
  await title("Redo");
  assert.equal(await label("D5").inputValue(), "800");
  await label("Project name").fill("Ranked orders");
  const dest = path.join(dir, "Ranked orders.xlsx");
  await click("Export");
  const download = native ? null : p.waitForEvent("download");
  await click("XLSX");
  if (download) await (await download).saveAs(dest);
  for (let t = 0; t < 120 && !fs.existsSync(dest); t++) await delay(100);
  const wb = new Excel.Workbook();
  await wb.xlsx.readFile(dest);
  const sheet = wb.getWorksheet("Orders");
  assert.equal(sheet.getCell("A1").font.bold, true);

  assert.equal(sheet.getCell("F2").value, 1300);
  assert.equal(sheet.getCell("D5").formula, "C5*2");
  assert.equal(sheet.getCell("D5").result, 800);
  await title("Home");
  await p.locator("main>input").setInputFiles(dest);
  await label("C5").waitFor();
  assert.equal(await label("D5").inputValue(), "800");
  assert.equal(await label("A6").inputValue(), "Iris");
  await title("Home");
  console.log(
    "RankOrders.bas three-key VBA sort, duplicate removal, preview, undo, redo and XLSX reopen passed",
  );
}
