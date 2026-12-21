import Excel from "exceljs";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
export async function tableEdits(p, dir, native) {
  const wb = new Excel.Workbook(),
    sheet = wb.addWorksheet("Jobs"),
    report = wb.addWorksheet("Totals");
  sheet.addTable({
    name: "Orders",
    ref: "A1",
    headerRow: true,
    totalsRow: false,
    columns: ["Job", "Qty", "Rate", "Amount"].map((name) => ({ name })),
    rows: [
      ["Cards", 10, 3, null],
      ["Forms", 20, 2, null],
    ],
  });
  sheet.getCell("F1").value = { formula: "SUM(Orders[Amount])", result: 0 };
  report.getCell("A1").value = { formula: "SUM(Orders[Qty])", result: 0 };
  report.getCell("A2").value = {
    formula: '"Orders[Qty]"',
    result: "Orders[Qty]",
  };
  const label = (k) => p.getByLabel(k, { exact: true });
  const load = (file) => p.locator("main>input").setInputFiles(file);
  const home = () => p.getByTitle("Home", { exact: true }).click();
  const edit = async (k, value) => {
    await label(k).fill(value);
    await label("F2").focus();
  };
  const check = async (k, v) =>
    assert.equal(await label(k).inputValue(), String(v), k);
  const input = path.join(dir, "Jobs.xlsx");
  await wb.xlsx.writeFile(input);
  await load(input);
  await edit("D2", "=[@Qty]*");
  await check("D3", "");
  await edit("D2", "");
  await edit("D2", "=[@Qty]*[@Rate]");
  await check("D3", 40);
  await check("F1", 70);
  await edit("A4", "Labels");
  await edit("B4", "50");
  await edit("C4", "2");
  await check("F1", 170);
  await edit("B1", "Print quantity");
  await check("D4", 100);
  await check("F1", 170);
  await edit("B1", "Rate");
  await check("B1", "Print quantity");
  await edit("D3", "35");
  await edit("A5", "Envelopes");
  await check("D5", "");
  await edit("C6", "");
  await edit("A7", "Separate note");
  await check("F1", 165);
  await label("Project name").fill("Expanded");
  const dest = path.join(dir, "Expanded.xlsx");
  const download = native ? null : p.waitForEvent("download");
  for (const text of ["Export", "XLSX"])
    await p.getByText(text, { exact: true }).first().click();
  if (download) await (await download).saveAs(dest);
  for (let i = 0; i < 100 && !fs.existsSync(dest); i++) await delay(100);
  const out = new Excel.Workbook();
  await out.xlsx.readFile(dest);
  const jobs = out.getWorksheet(1);
  assert.equal(jobs.getTable("Orders").model.tableRef, "A1:D5");
  assert.match(jobs.getCell("D4").formula, /Print quantity/);
  assert.equal(
    out.getWorksheet(2).getCell("A1").formula,
    "SUM(Orders[Print quantity])",
  );
  assert.equal(out.getWorksheet(2).getCell("A1").result, 80);
  assert.equal(out.getWorksheet(2).getCell("A2").formula, '"Orders[Qty]"');
  await home();
  await load(dest);
  await label("F1").waitFor();
  await check("F1", 165);
  await check("D3", 35);
  await home();
  console.log(
    "Automatic table growth, calculated fill, override preservation and header rename passed XLSX reopen",
  );
}
