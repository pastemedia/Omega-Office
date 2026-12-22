import JSZip from "jszip";
import Excel from "exceljs";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
export async function pivotReport(p, dir, native = false) {
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const label = (t) => p.getByLabel(t, { exact: true });
  const home = () => p.getByTitle("Home", { exact: true }).click();
  const open = (name) =>
    p.locator("main>input").setInputFiles(path.join(dir, name));
  const save = async (label, name) => {
    const file = path.join(dir, name + ".xlsx");
    await p.getByLabel("Project name").fill(name);
    await click("Export");
    const dl = native ? null : p.waitForEvent("download");
    await click(label);
    if (dl) await (await dl).saveAs(file);
    for (let n = 0; n < 150 && !fs.existsSync(file); n++) await delay(100);
    return JSZip.loadAsync(fs.readFileSync(file));
  };
  const source = {
    name: "Orders",
    cells: {},
    styles: {},
    widths: [22, 19, 17, 20],
    chart: "",
  };
  const rows = [
    ["Job", "Copies", "Press", "Status"],
    ["Books", 300, "Digital", "Printed"],
    ["Labels", 500, "Offset", "Printed"],
    ["Books", 100, "Digital", "Printed"],
    ["Books", 900, "Offset", "Cancelled"],
    ["Labels", 250, "Digital", "Printed"],
    ["Books", 200, "Offset", "Printed"],
  ];
  rows.forEach((row, i) =>
    row.forEach((value, j) => {
      const key = "ABCD"[j] + (i + 1);
      source.cells[key] = value;
      source.styles[key] = i
        ? { background: i % 2 ? "#eef6f8" : "#ffffff" }
        : { background: "#175465", color: "#ffffff", fontWeight: "bold" };
    }),
  );
  const tab = (t) =>
    p.locator(".sheetTabs").getByText(t, { exact: true }).click();
  fs.writeFileSync(
    path.join(dir, "Orders.omega"),
    JSON.stringify({ name: "Orders", type: 1, data: [source] }),
  );
  await open("Orders.omega");
  await tab("Orders");
  await click("Pivot table");
  const field = (name) =>
    p.locator(".dialog.pivot").getByLabel(new RegExp("^" + name));
  await field("column").selectOption("2");
  await field("Order").selectOption("Label");
  await click("Create pivot");
  assert.equal(await label("C2").inputValue(), "1100");
  await click("Slicers");
  await label("Slicer field").selectOption("3");
  await p.locator(".slice10").getByText("Printed").click();
  await click("Apply slicers");
  assert.equal(await label("C2").inputValue(), "200");
  assert.equal(await label("B4").inputValue(), "650");
  const plain = await save("XLSX", "Plain orders");
  assert.equal(plain.file("customXml/item1.xml"), null);
  const zip = await save("XLSX with Omega reports", "Print-Pivot");
  const xml = await zip.file("customXml/item1.xml").async("string");
  assert.match(xml, /"filters":\{"3":\["Printed"\]\}/);
  const wb = new Excel.Workbook();
  await wb.xlsx.readFile(path.join(dir, "Print-Pivot.xlsx"));
  assert.equal(wb.getWorksheet("Pivot 1").getCell("C4").value, 700);
  await home();
  await open("Print-Pivot.xlsx");
  await tab("Orders");
  await label("B2").fill("600");
  await label("B2").blur();
  await tab("Pivot 1");
  await click("Refresh pivot");
  assert.equal(await label("B4").inputValue(), "950");
  assert.equal(await label("C4").inputValue(), "700");
  await click("Edit pivot");
  assert.equal(await field("Order").inputValue(), "Label");
  assert.equal(await field("column").inputValue(), "2");
  await field("Calculate").selectOption("Average");
  await click("Update pivot");
  assert.equal(await label("B2").inputValue(), "350");
  assert.equal(await label("C2").inputValue(), "200");
  if (!native && process.env.OMEGA_CAPTURE)
    await p.screenshot({ path: path.join(dir, "report.png") });
  await tab("Orders");
  await click("Pivot table");
  assert.equal(await field("Calculate").inputValue(), "Sum");
  assert.equal(await field("column").inputValue(), "-1");
  await click("Create pivot");
  await click("Export");
  await click("XLSX + native PivotTables");
  await p
    .getByText(/Clear slicers before creating native/)
    .first()
    .waitFor();
  await tab("Pivot 1");
  await click("Slicers");
  await p.locator(".dialog.queryBox").getByText("Clear all").click();
  await click("Apply slicers");
  const nativeZip = await save("XLSX + native PivotTables", "Native-Orders");
  const part = (path) => nativeZip.file("xl/" + path).async("string");
  const book = await part("workbook.xml");
  assert.match(
    book,
    /<pivotCaches><pivotCache cacheId="1".*<pivotCache cacheId="2"/,
  );
  for (const id of [1, 2]) {
    assert.match(
      await part("worksheets/_rels/sheet" + (3 + id) + ".xml.rels"),
      new RegExp("pivotTables/pivotTable" + id + ".xml"),
    );
    assert.match(
      await part("pivotCache/pivotCacheDefinition" + id + ".xml"),
      /ref="A1:D7" sheet="Orders"/,
    );
    const records = await part("pivotCache/pivotCacheRecords" + id + ".xml");
    assert.equal(records.match(/<r>/g).length, 6);
    assert.match(records, /<n v="600"/);
    const table = await part("pivotTables/pivotTable" + id + ".xml");
    assert.match(table, id === 1 ? /subtotal="average"/ : /subtotal="sum"/);
  }
  await home();
  await open("Native-Orders.xlsx");
  await tab("Excel Pivot 1");
  await p
    .getByText(/Native PivotTables open as saved cells/)
    .first()
    .waitFor();
  assert.equal(await label("B3").inputValue(), "350");
  assert.equal(await label("C3").inputValue(), "550");
  await tab("Excel Pivot 2");
  assert.equal(await label("B4").inputValue(), "2550");
  await tab("Pivot 1");
  await click("Refresh pivot");
  assert.equal(await label("C2").inputValue(), "550");
  await home();
  console.log(
    "Two native PivotTables, cached values, slicer guard and XLSX reopen passed",
  );
  // Use only OOXML definitions. Hide Labels in the first pivot, and
  // disconnect the second cache to exercise the saved-cells fallback.
  nativeZip.remove("customXml");
  nativeZip.file(
    "xl/_rels/workbook.xml.rels",
    (await part("_rels/workbook.xml.rels")).replace(
      /<Relationship Id="rIdOmegaReports"[^>]+\/>/,
      "",
    ),
  );
  nativeZip.file(
    "[Content_Types].xml",
    (await nativeZip.file("[Content_Types].xml").async("string")).replace(
      /<Override PartName="\/customXml[^>]+\/>/,
      "",
    ),
  );
  nativeZip.file(
    "xl/pivotTables/pivotTable1.xml",
    (await part("pivotTables/pivotTable1.xml")).replace(
      '<item x="1"/>',
      '<item x="1" h="1"/>',
    ),
  );
  nativeZip.file(
    "xl/pivotTables/_rels/pivotTable2.xml.rels",
    (await part("pivotTables/_rels/pivotTable2.xml.rels")).replace(
      "pivotCacheDefinition2.xml",
      "pivotCacheDefinition1.xml",
    ),
  );
  fs.writeFileSync(
    path.join(dir, "ImportedViews.xlsx"),
    await nativeZip.generateAsync({ type: "nodebuffer" }),
  );
  await open("ImportedViews.xlsx");
  await tab("Excel Pivot 2");
  assert.equal(await label("Copy pivot").count(), 0);
  assert.equal(await label("B4").inputValue(), "2550");
  await tab("Orders");
  await label("B2").fill("700");
  await label("B2").blur();
  await tab("Excel Pivot 1");
  await label("Copy pivot").selectOption("0");
  await tab("Pivot 3");
  assert.equal(await label("B2").inputValue(), "400");
  assert.equal(await label("A3").inputValue(), "Grand Total");
  await click("Edit pivot");
  assert.equal(await field("Calculate").inputValue(), "Average");
  await field("Calculate").selectOption("Sum");
  await click("Update pivot");
  assert.equal(await label("B2").inputValue(), "800");
  await tab("Excel Pivot 1");
  assert.equal(await label("B3").inputValue(), "350");
  await save("XLSX with Omega reports", "ImportedSummary");
  await home();
  await open("ImportedSummary.xlsx");
  await tab("Pivot 3");
  await click("Refresh pivot");
  assert.equal(await label("B2").inputValue(), "800");
  assert.equal(await label("A3").inputValue(), "Grand Total");
  await home();
  console.log(
    "Native pivot copy without custom XML, newer source values, hidden items, mismatched cache fallback, edit and reopen passed",
  );
  zip.file("customXml/item1.xml", xml.replace('"column":2', '"column":16384'));
  fs.writeFileSync(
    path.join(dir, "InvalidPivot.xlsx"),
    await zip.generateAsync({ type: "nodebuffer" }),
  );
  await open("InvalidPivot.xlsx");
  await tab("Pivot 1");
  assert.equal(await label("B4").inputValue(), "650");
  assert.equal(await p.getByText("Edit pivot", { exact: true }).count(), 0);
  await home();
  console.log(
    "Pivot XLSX source edit, slicers, totals, average, plain export and invalid field fallback passed",
  );
}
