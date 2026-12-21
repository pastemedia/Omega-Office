import Excel from "exceljs";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
export async function sheets27(p, dir, native) {
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const open = (name) =>
    p.locator("main>input").setInputFiles(path.join(dir, name));
  const home = () => p.getByTitle("Home", { exact: true }).click();
  const wb = new Excel.Workbook(),
    s = wb.addWorksheet("Analysis");
  s.addRows([
    [1, 2, 1, 10],
    [2, 4, 0, 9],
    [3, 8, 0, 11],
    [4, 16, 1, 16],
  ]);
  for (const [k, formula] of Object.entries({
    E1: "LINEST(B1:B4,A1:A4,TRUE,TRUE)",
    G1: "LOGEST(B1:B4,A1:A4)",
    I1: "FREQUENCY(B1:B4,A1:A4)",
    J1: "GROWTH(B1:B4,A1:A4,A1:A2)",
    G3: "TREND(B1:B4,,A1:A2)",
    E7: "LINEST(D1:D4,B1:C4)",
    E9: "LINEST(D1:D4,A1:A4,FALSE)",
    J6: "GROWTH(B1:B4)",
    E11: "TREND(D1:D4,A1:A4,A1:A2)",
  }))
    s.getCell(k).value = { formula, result: 0 };
  await wb.xlsx.writeFile(path.join(dir, "Forecast.xlsx"));
  async function check() {
    await p.locator(".sheetTabs").getByText("Analysis").waitFor();
    for (const [k, v] of Object.entries({
      E1: 4.6,
      F1: -4,
      E3: 0.92,
      F4: 2,
      E5: 105.8,
      F5: 9.2,
      G1: 2,
      H1: 1,
      I1: 0,
      I2: 1,
      I3: 0,
      I4: 1,
      I5: 2,
      J1: 2,
      J2: 4,
      G3: 0.6,
      G4: 5.2,
      J9: 16,
      F9: 0,
      E7: 90 / 53,
      F7: 23 / 53,
      G7: 392 / 53,
    })) {
      const actual = await p.getByLabel(k, { exact: true }).inputValue();
      assert.ok(
        actual !== "" && Math.abs(Number(actual) - v) < 1e-7,
        k + " got " + actual + " expected " + v,
      );
    }
  }
  await open("Forecast.xlsx");
  await check();
  const dest = path.join(dir, "Regression.xlsx"),
    download = native ? null : p.waitForEvent("download");
  await click("Export");
  await click("XLSX");
  if (!native) await (await download).saveAs(dest);
  for (let i = 0; i < 100 && !fs.existsSync(dest); i++) await delay(100);
  const out = new Excel.Workbook();
  await out.xlsx.readFile(dest);
  const sheet = out.getWorksheet(1);
  assert.equal(sheet.getCell("E1").value.ref, "E1:F5");
  assert.equal(sheet.getCell("I1").value.ref, "I1:I5");
  assert.equal(sheet.getCell("I5").value, 2);
  await home();
  await open("Regression.xlsx");
  await check();
  await home();
  console.log("Excel regression and FREQUENCY round trip passed");
}
