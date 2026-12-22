import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import Excel from "exceljs";
import { setTimeout as delay } from "node:timers/promises";
export async function pivotDashboard(p, dir, native) {
  const sheet = (name, cells) => ({
    name,
    cells,
    widths: [22, 22, 22],
    styles: {},
    chart: "",
  });
  const source = sheet("Orders", {
    A1: "Job",
    B1: "Copies",
    C1: "Press",
    A2: "Books",
    B2: 300,
    C2: "Digital",
    A3: "Labels",
    B3: 250,
    C3: "Digital",
    A4: "Books",
    B4: 100,
    C4: "Digital",
    A5: "Books",
    B5: 200,
    C5: "Offset",
    A6: "Labels",
    B6: 500,
    C6: "Offset",
  });
  const report = {
    ...sheet("Pivot 1", {
      A1: "Job",
      B1: "Digital",
      C1: "Offset",
      A2: "Labels",
      B2: 250,
      C2: 500,
      A3: "Books",
      B3: 400,
      C3: 200,
      A4: "Grand Total",
      B4: 650,
      C4: 700,
    }),
    pivot: {
      source: "Orders",
      row: 0,
      column: 2,
      value: 1,
      op: "Sum",
      end: 6,
      sort: "Largest",
      totals: true,
    },
  };
  const board = sheet("Dashboard", {
    A1: "Job",
    B1: "Books",
    A2: "Digital copies",
    B2: '=GETPIVOTDATA("Copies",\'Pivot 1\'!$A$1,"Job",B1,"Press","Digital")',
    A3: "All digital",
    B3: '=GETPIVOTDATA("Sum of Copies",\'Pivot 1\'!$A$1,"Press","Digital")',
    A4: "Twice selected",
    B4: "=2*B2",
  });
  const file = path.join(dir, "Print dashboard.omega");
  fs.writeFileSync(
    file,
    JSON.stringify({
      type: 1,
      name: "Print dashboard",
      data: [board, source, report],
    }),
  );
  const open = (f) => p.locator("main>input").setInputFiles(f);
  const label = (k) => p.getByLabel(k, { exact: true });
  const tab = (n) =>
    p.locator(".sheetTabs").getByText(n, { exact: true }).click();
  const click = (n) => p.getByText(n, { exact: true }).first().click();
  const edit = async (k, v) => {
    await label(k).fill(v);
    await label(k).blur();
  };
  const check = async (k, v) =>
    assert.equal(await label(k).inputValue(), String(v), k);
  const save = async (command, name) => {
    await label("Project name").fill(name);
    await click("Export");
    const dl = native ? null : p.waitForEvent("download");
    await click(command);
    const dest = path.join(dir, name + ".xlsx");
    if (dl) await (await dl).saveAs(dest);
    for (let i = 0; i < 120 && !fs.existsSync(dest); i++) await delay(100);
    const book = new Excel.Workbook();
    await book.xlsx.readFile(dest);
    const value = book.getWorksheet("Dashboard").getCell("B2");
    assert.equal(value.result, 1000);
    assert.ok(
      value.formula.includes(
        command.includes("native") ? "'Excel Pivot 1'!$A$1" : "'Pivot 1'!$A$1",
      ),
      value.formula,
    );
    await p.getByTitle("Home", { exact: true }).click();
    await open(dest);
    await tab("Dashboard");
    await check("B2", 1000);
    await check("B3", 1250);
    await check("B4", 2000);
  };
  await open(file);
  await tab("Dashboard");
  await check("B2", 400);
  await check("B3", 650);
  await tab("Orders");
  await edit("B2", "900");
  await tab("Dashboard");
  await check("B2", 400);
  await tab("Pivot 1");
  await check("A3", "Books");
  await click("Refresh pivot");
  await check("A2", "Books");
  await tab("Dashboard");
  await check("B4", 2000);
  await save("XLSX with Omega reports", "Linked report");
  await save("XLSX + native PivotTables", "Linked native pivot");
  await edit("B1", "Labels");
  await check("B2", 250);
  await check("B4", 500);
  await edit("B1", "Missing");
  await check("B2", "#REF!");
  await p.getByTitle("Home", { exact: true }).click();
  console.log(
    "GETPIVOTDATA dashboard, source refresh, cached results, Omega and native XLSX anchors, reopen and item changes passed",
  );
}
