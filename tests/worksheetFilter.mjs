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
  ws.getCell("A10").value = "Visible median";
  ws.getCell("B10").value = {
    formula: "_xlfn.AGGREGATE(12,3,B2:B7)",
    result: -1,
  };
  ws.getCell("A11").value = "Largest visible";
  ws.getCell("B11").value = {
    formula: "_xlfn.AGGREGATE(14,7,B2:B7,1)",
    result: -1,
  };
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
  await check("B10", 25);
  await check("B11", 30);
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
  await check("B10", 26);
  await check("B11", 26);
  async function saveWorkbook(name) {
    await label("Project name").fill(name);
    const dest = path.join(dir, name + ".xlsx");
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
    return [dest, xml];
  }
  const [dest, xml] = await saveWorkbook("FilteredInvoices");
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
  assert.match(xml, /<f>_xlfn\.AGGREGATE\(14,7,B2:B7,1\)<\/f>/);
  await check("B10", 26);
  await check("B11", 26);
  await check("B9", 26);
  await tab("Data");
  await cmd("Clear saved filters");
  await check("B8", 186);
  await check("B9", 146);
  await check("B10", 20);
  await check("B11", 80);
  console.log(
    "AGGREGATE median and largest recalculated after XLSX import, editing, filtering, export and reopening",
  );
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
  await label("B5").fill("40");
  await label("A1").focus();
  await tab("Data");
  const rank = async () => {
    await cmd("Column filter");
    await label("Filter column").selectOption("1");
    await btn("Rank");
  };
  await rank();
  await label("Rank amount").fill("501");
  await btn("Apply filter");
  await p.getByRole("alert").filter({ hasText: "500" }).waitFor();
  await label("Rank amount").fill("2");
  assert.match(
    await p.locator(".worksheetFilter output").innerText(),
    /3 of 6 numeric cells match/,
  );
  await btn("Apply filter");
  await check("B9", 160);
  const [ranked, result] = await saveWorkbook("RankedInvoices");
  assert.match(result, /<top10 top="1" percent="0" val="2" filterVal="40"/);
  await home();
  await load(ranked);
  await check("B8", 160);
  await tab("Data");
  await rank();
  assert.equal(await label("Rank amount").inputValue(), "2");
  await label("Rank direction").selectOption("bottom");
  await label("Rank unit").selectOption("percent");
  await label("Rank amount").fill("50");
  await btn("Apply filter");
  await check("B9", 40);
  await label("B2").fill("60");
  await label("A1").focus();
  await cmd("Reapply");
  await check("B9", 105);
  await rank();
  await label("Rank direction").selectOption("aboveAverage");
  await btn("Apply filter");
  await check("B9", 140);
  await rank();
  await label("Rank direction").selectOption("belowAverage");
  await btn("Apply filter");
  await check("B9", 105);
  const [avg, avgXML] = await saveWorkbook("BelowAverage");
  assert.match(avgXML, /<dynamicFilter type="belowAverage" val="40\.833/);
  await home();
  await load(avg);
  await check("B9", 105);
  await tab("Data");
  await rank();
  assert.equal(await label("Rank direction").inputValue(), "belowAverage");
  await btn("Cancel");
  console.log(
    "Worksheet ranking, ties, bottom percentage, reapply, averages and native top10 XLSX passed",
  );
  await home();
  console.log(
    "Worksheet AutoFilter list, blanks, comparisons, reapply, hidden rows, SUBTOTAL and XLSX round trip passed",
  );
}
