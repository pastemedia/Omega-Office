import JSZip from "jszip";
import Excel from "exceljs";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
export async function worksheetFilter(p, dir, native) {
  const wb = new Excel.Workbook(),
    ws = wb.addWorksheet("Invoices");
  ws.addRows([
    ["Job", "Amount", "Staff"],
    ["Poster", 15, "A"],
    ["Print & Bind", 5, "A"],
    ["Print & Bind", 20, "A"],
    [null, 30, "B"],
    ["Print & Bind", 40, "B"],
    ["Print & Bind", 80, "C"],
  ]);
  ws.autoFilter = "A1:C7";
  for (const row of [2, 3, 6, 7]) ws.getRow(row).hidden = true;
  ws.getCell("B8").value = { formula: "SUBTOTAL(9,B2:B7)", result: 90 };
  ws.getCell("B9").value = { formula: "SUBTOTAL(109,B2:B7)", result: 50 };
  const part = "xl/worksheets/sheet1.xml",
    zip = await JSZip.loadAsync(await wb.xlsx.writeBuffer());
  zip.file(
    part,
    (await zip.file(part).async("string")).replace(
      /<autoFilter[^>]*\/>/,
      '<autoFilter ref="A1:C7"><filterColumn colId="0"><filters blank="1"><filter val="Print &amp; Bind"/></filters></filterColumn><filterColumn colId="1"><customFilters and="1"><customFilter operator="greaterThan" val="10"/><customFilter operator="lessThanOrEqual" val="50"/></customFilters></filterColumn></autoFilter>',
    ),
  );
  const source = path.join(dir, "Invoices.xlsx");
  fs.writeFileSync(source, await zip.generateAsync({ type: "nodebuffer" }));
  const load = (file) => p.locator("main>input").setInputFiles(file);
  const home = () => p.getByTitle("Home", { exact: true }).click();
  const label = (k) => p.getByLabel(k, { exact: true });
  const check = async (k, v) =>
    assert.equal(await label(k).inputValue(), String(v), k);
  const tab = (name) =>
    p.locator(".srTabs nav").getByText(name, { exact: true }).click();
  const cmd = (name) =>
    p.locator(".srStrip").getByTitle(name, { exact: true }).click();
  const btn = (name) => p.getByRole("button", { name, exact: true }).click();
  await load(source);
  await check("B8", 90);
  await check("B9", 50);
  await tab("Data");
  await cmd("Column filter");
  assert.equal(await label("Filter range").inputValue(), "A1:C7");
  await label("Filter column").selectOption("1");
  await label("Criterion 1").fill("25");
  await btn("Apply filter");
  await check("B8", 70);
  await check("B9", 30);
  await label("B5").fill("26");
  await label("A1").focus();
  await cmd("Reapply");
  await check("B9", 26);
  await label("Project name").fill("FilteredInvoices");
  const dest = path.join(dir, "FilteredInvoices.xlsx");
  const download = native ? null : p.waitForEvent("download");
  for (const text of ["Export", "XLSX"])
    await p.getByText(text, { exact: true }).first().click();
  if (download) await (await download).saveAs(dest);
  for (let i = 0; i < 100 && !fs.existsSync(dest); i++) await delay(100);
  const xml = await (
    await JSZip.loadAsync(fs.readFileSync(dest))
  )
    .file(part)
    .async("string");
  assert.match(xml, /<filters blank="1"><filter val="Print &amp; Bind"/);
  assert.match(
    xml,
    /<customFilters and="1"><customFilter operator="greaterThan" val="25"/,
  );
  assert.match(xml, /<sheetPr filterMode="1"/);
  assert.match(xml, /<row r="4"[^>]*hidden="1"/);
  await home();
  await load(dest);
  await check("B8", 66);
  await check("B9", 26);
  await tab("Data");
  await cmd("Clear saved filters");
  await check("B8", 186);
  await check("B9", 146);
  assert.equal(await label("A6").count(), 0);
  await cmd("Column filter");
  await label("Filter column").selectOption("2");
  await btn("Choose values");
  await p.locator(".filterChoices").getByText("A", { exact: true }).click();
  await btn("Apply filter");
  await check("B8", 40);
  await check("B9", 40);
  await label("C2").fill("B");
  await label("A1").focus();
  await cmd("Reapply");
  await check("B8", 25);
  await cmd("Clear saved filters");
  await cmd("Column filter");
  await label("Filter column").selectOption("0");
  await label("Criterion 1").fill("p?int*");
  await btn("Add comparison");
  await label("Combine comparisons").selectOption("or");
  await label("Criterion 2").fill("POSTER");
  await btn("Apply filter");
  await check("B8", 160);
  await check("B9", 120);
  await cmd("Column filter");
  await label("Filter column").selectOption("0");
  await btn("Clear column");
  await check("B8", 186);
  await tab("View");
  await cmd("Unhide all rows");
  await check("B9", 186);
  await home();
  console.log(
    "Worksheet AutoFilter list, blanks, comparisons, reapply, hidden rows, SUBTOTAL and XLSX round trip passed",
  );
}
