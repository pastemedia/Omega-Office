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
  // The criteria columns constrain the same quantity field twice.
  s.getRow(7).values = ["Region", "Qty", "Price"];
  s.getRow(8).values = ["North", 2, 5];
  s.getRow(9).values = ["Northeast", 4, 10];
  s.getRow(10).values = ["South", 6, 15];
  s.getRow(11).values = ["West", 8, 20];
  s.getRow(13).values = ["Region", "Qty", "Qty"];
  s.getRow(14).values = ["N*", ">1", "<5"];
  s.getRow(15).values = ["South"];
  s.getRow(17).values = ["Region"];
  s.getRow(18).values = ["South"];
  for (const [k, formula] of Object.entries({
    K1: 'DSUM(A7:C11,"Qty",A13:C15)',
    K2: "DPRODUCT(A7:C11,2,A13:C15)",
    K3: 'DCOUNT(A7:C11,"Region",A13:C15)',
    K4: 'DCOUNTA(A7:C11,"Region",A13:C15)',
    K5: "DGET(A7:C11,3,A17:A18)",
    K6: 'DMIN(A7:C11,"qty",A13:C15)',
    K7: "DMAX(A7:C11,2,A13:C15)",
    K8: "DAVERAGE(A7:C11,2,A13:C15)",
    K9: "DVAR(A7:C11,2,A13:C15)",
    K10: "DVARP(A7:C11,2,A13:C15)",
    K11: "DSTDEV(A7:C11,2,A13:C15)",
    K12: "DSTDEVP(A7:C11,2,A13:C15)",
    L1: "DCOUNT(A7:C11,,A13:C15)",
    L2: "IFERROR(DGET(A7:C11,2,A13:C15),-1)",
    L3: "DSUM(A7:C11,2,A13:C14)",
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
      K1: 12,
      K2: 48,
      K3: 0,
      K4: 3,
      K5: 15,
      K6: 2,
      K7: 6,
      K8: 4,
      K9: 4,
      K10: 8 / 3,
      K11: 2,
      K12: Math.sqrt(8 / 3),
      L1: 3,
      L2: -1,
      L3: 6,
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
  assert.equal(sheet.getCell("K1").formula, 'DSUM(A7:C11,"Qty",A13:C15)');
  assert.equal(sheet.getCell("K1").result, 12);
  await home();
  await open("Regression.xlsx");
  await check();
  await home();
  console.log("12 Excel database functions passed XLSX round trip");
  console.log("Excel regression and FREQUENCY round trip passed");
}
