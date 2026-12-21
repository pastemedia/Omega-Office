import JSZip from "jszip";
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
  const panel = () =>
    p
      .locator(".srStrip")
      .getByTitle("Format as Table", { exact: true })
      .click();
  const totalsButton = (text) =>
    p.getByRole("button", { name: text, exact: true }).click();
  await panel();
  await totalsButton("Add totals row");
  await check("D6", 165);
  await check("F1", 165);
  await label("Orders Print quantity total").selectOption("average");
  assert.ok(Math.abs(+(await label("B6").inputValue()) - 80 / 3) < 0.00001);
  await label("Orders Print quantity total").selectOption("sum");
  await check("B6", 80);
  await edit("F3", "=Orders[[#Totals],[Amount]]");
  await edit("F4", "=ROWS(Orders[#Data])");
  await edit("F5", "=ROWS(Orders[#All])");
  await check("F3", 165);
  await check("F4", 4);
  await check("F5", 6);
  await edit("C6", "=MAX(Orders[Rate])+2");
  await check("C6", 5);
  const filter = p.locator(".srStrip input[placeholder='Filter rows']").first();
  await filter.fill("Forms");
  await check("D6", 35);
  await check("B6", 20);
  await check("F1", 165);
  assert.equal(await label("A2").count(), 0);
  await filter.fill("no matching job");
  await check("D6", 0);
  await filter.fill("");
  await check("D6", 165);
  await label("B2").click();
  const tab = (name) =>
    p.locator(".srTabs").getByText(name, { exact: true }).click();
  await tab("View");
  const command = (name) =>
    p.locator(".srStrip").getByTitle(name, { exact: true }).click();
  await command("Hide selected rows");
  await check("D6", 135);
  assert.equal(await label("B2").count(), 0);
  await tab("Home");
  console.log(
    "SUBTOTAL filter, hidden rows, unmatched rows and restored totals passed",
  );
  await label("Project name").fill("Expanded");
  const dest = path.join(dir, "Expanded.xlsx");
  const download = native ? null : p.waitForEvent("download");
  for (const text of ["Export", "XLSX"])
    await p.getByText(text, { exact: true }).first().click();
  if (download) await (await download).saveAs(dest);
  for (let i = 0; i < 100 && !fs.existsSync(dest); i++) await delay(100);
  const zip = await JSZip.loadAsync(fs.readFileSync(dest));
  const xml = await zip.file("xl/tables/table1.xml").async("string");
  assert.match(
    xml,
    /<totalsRowFormula>MAX\(Orders\[Rate\]\)\+2<\/totalsRowFormula>/,
  );
  zip.file("xl/tables/table1.xml", xml.replace(' headerRowCount="1"', ""));
  const implicit = path.join(dir, "ImplicitHeaders.xlsx");
  fs.writeFileSync(implicit, await zip.generateAsync({ type: "nodebuffer" }));
  assert.match(xml, /ref="A1:D6"[^>]*totalsRowCount="1"/);
  assert.match(xml, /name="Print quantity" totalsRowFunction="sum"/);
  assert.match(xml, /name="Rate" totalsRowFunction="custom"/);
  const jobs = await zip.file("xl/worksheets/sheet1.xml").async("string");
  const summary = await zip.file("xl/worksheets/sheet2.xml").async("string");
  assert.match(jobs, /<row r="2"[^>]*hidden="1"/);
  assert.match(jobs, /<c r="D6"[^>]*><f>[^<]+<\/f><v>135<\/v>/);
  assert.match(jobs, /<c r="C6"[^>]*><f>[^<]+<\/f><v>5<\/v>/);
  assert.match(jobs, /<c r="D4"[^>]*><f>[^<]*Print quantity/);
  assert.ok(summary.includes("<f>SUM(Orders[Print quantity])</f><v>80</v>"));
  assert.ok(summary.includes("&quot;Orders[Qty]&quot;"));
  await home();
  await load(implicit);
  await label("F1").waitFor();
  await check("F1", 165);
  await check("D3", 35);
  await check("D6", 135);
  assert.equal(await label("B2").count(), 0);
  await tab("View");
  await command("Unhide all rows");
  await tab("Home");
  await check("D6", 165);
  await edit("B2", "20");
  await check("D6", 195);
  await check("F3", 195);
  await panel();
  await totalsButton("Remove totals row");
  await check("F1", 195);
  await check("D6", "");
  await check("C6", 5);
  await totalsButton("Add totals row");
  await check("C6", 5);
  await check("D6", "");
  console.log(
    "Native table totals, custom calculations, implicit headers, occupied row protection and XLSX reopen passed",
  );
  await home();
  console.log(
    "Automatic table growth, calculated fill, override preservation and header rename passed XLSX reopen",
  );
}
