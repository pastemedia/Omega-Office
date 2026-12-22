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
  // Build a source starting at C3. Single page selections index pivot items,
  // not shared cache values. Item 1 below points to shared value 0 (Printed).
  const orders = new Excel.Workbook();
  const jobs = orders.addWorksheet("Press jobs");
  jobs.getCell("A1").value = "Production log";
  jobs.getCell("A4").value = "Outside the source";
  jobs.getCell("C1").value = "Excluded";
  jobs.getCell("D1").value = 9999;
  const jobRows = rows.slice(1).map((r) => r.slice());
  jobRows[0][1] = 600;
  jobs.addTable({
    name: "PressOrders",
    ref: "C3",
    headerRow: true,
    totalsRow: true,
    columns: rows[0].map((name, i) => ({
      name,
      ...(i === 1 ? { totalsRowFunction: "sum" } : {}),
    })),
    rows: jobRows,
  });
  for (const col of ["A", "C", "D", "E", "F"]) jobs.getColumn(col).width = 22;
  const report = orders.addWorksheet("Printed copies");
  report.addRows([
    ["Status", "Printed"],
    [],
    ["Job", "Sum of Copies"],
    ["Books", 900],
    ["Labels", 750],
    ["Grand Total", 1650],
  ]);
  report.getColumn(1).width = 24;
  report.getColumn(2).width = 22;
  for (const n of [1, 3, 6])
    report.getRow(n).font = { bold: true, color: { argb: "FF175465" } };
  const fixture = await JSZip.loadAsync(await orders.xlsx.writeBuffer());
  async function replace(path, from, to) {
    const original = await fixture.file(path).async("string");
    const updated = original.replace(from, to);
    assert.notEqual(updated, original, path);
    fixture.file(path, updated);
  }
  for (const path of [
    "pivotTables/pivotTable2.xml",
    "pivotTables/_rels/pivotTable2.xml.rels",
    "pivotCache/pivotCacheDefinition2.xml",
    "pivotCache/_rels/pivotCacheDefinition2.xml.rels",
    "pivotCache/pivotCacheRecords2.xml",
  ])
    fixture.file("xl/" + path, await part(path));
  fixture.file(
    "xl/worksheets/_rels/sheet2.xml.rels",
    await part("worksheets/_rels/sheet5.xml.rels"),
  );
  const overrides = (
    await nativeZip.file("[Content_Types].xml").async("string")
  ).match(/<Override PartName="\/xl\/pivot[^"]+2\.xml"[^>]*\/>/g);
  assert.equal(overrides.length, 3);
  await replace(
    "[Content_Types].xml",
    "</Types>",
    overrides.join("") + "</Types>",
  );
  await replace(
    "xl/workbook.xml",
    "</workbook>",
    '<pivotCaches><pivotCache cacheId="2" r:id="rIdOmegaPivot2"/></pivotCaches></workbook>',
  );
  await replace(
    "xl/_rels/workbook.xml.rels",
    "</Relationships>",
    (await part("_rels/workbook.xml.rels")).match(
      /<Relationship Id="rIdOmegaPivot2"[^>]+\/>/,
    )[0] + "</Relationships>",
  );
  const def = "xl/pivotCache/pivotCacheDefinition2.xml",
    pt = "xl/pivotTables/pivotTable2.xml";
  await replace(def, 'ref="A1:D7" sheet="Orders"', 'name="PressOrders"');
  await replace(
    def,
    /<cacheField name="Status">.*?<\/cacheField>/,
    '<cacheField name="Status"><sharedItems count="2"><s v="Printed"/><s v="Cancelled"/></sharedItems></cacheField>',
  );
  await replace(
    "xl/pivotCache/pivotCacheRecords2.xml",
    /<s v="(Printed|Cancelled)"\/>/g,
    (_, v) => (v === "Printed" ? '<x v="0"/>' : '<x v="1"/>'),
  );
  await replace(
    pt,
    'ref="A1:B4"',
    'ref="A3:B6" rowPageCount="1" colPageCount="1"',
  );
  await replace(
    pt,
    '<pivotField showAll="0"/></pivotFields>',
    '<pivotField axis="axisPage" showAll="0"><items count="3"><item x="1"/><item x="0"/><item t="default"/></items></pivotField></pivotFields>',
  );
  await replace(
    pt,
    "<dataFields",
    '<pageFields count="1"><pageField fld="3" item="1" hier="-1"/></pageFields><dataFields',
  );
  const writeFixture = async (name) =>
    fs.writeFileSync(
      path.join(dir, name),
      await fixture.generateAsync({ type: "nodebuffer" }),
    );
  await writeFixture("PressOrders.xlsx");
  await open("PressOrders.xlsx");
  await tab("Printed copies");
  await label("Copy pivot").selectOption("0");
  await tab("Pivot 1");
  assert.equal(await label("A1").inputValue(), "Job");
  assert.equal(await label("B4").inputValue(), "1650");
  await click("Edit pivot");
  assert.equal(await field("row").locator("option").count(), 4);
  assert.equal(await field("Last row").inputValue(), "9");
  await click("Cancel");
  await save("XLSX with Omega reports", "PageFilter");
  await home();
  await open("PageFilter.xlsx");
  await tab("Press jobs");
  await label("D4").fill("650");
  await label("D4").blur();
  await tab("Pivot 1");
  await click("Refresh pivot");
  assert.equal(await label("B4").inputValue(), "1700");
  await click("Slicers");
  await label("Slicer field").selectOption("5");
  assert.equal(
    await p
      .locator(".slice10")
      .getByText("Printed")
      .getAttribute("aria-pressed"),
    "true",
  );
  await p.locator(".dialog.queryBox").getByText("Clear all").click();
  await click("Apply slicers");
  assert.equal(await label("B4").inputValue(), "2600");
  const exported = await save("XLSX + native PivotTables", "BoundedPivot");
  const exportedCache = await exported
    .file("xl/pivotCache/pivotCacheDefinition1.xml")
    .async("string");
  assert.match(exportedCache, /ref="C3:F9" sheet="Press jobs"/);
  assert.match(exportedCache, /recordCount="6"/);
  assert.doesNotMatch(exportedCache, /Excluded|9999/);
  await home();
  await replace(def, 'name="PressOrders"', 'name="SourceRange"');
  await replace(
    "xl/workbook.xml",
    "<calcPr",
    "<definedNames><definedName name=\"SourceRange\">'Press jobs'!$C$3:$F$9</definedName></definedNames><calcPr",
  );
  await replace(
    pt,
    'axis="axisPage"',
    'axis="axisPage" multipleItemSelectionAllowed="1"',
  );
  await replace(pt, ' item="1"', "");
  await replace(
    pt,
    '<item x="1"/><item x="0"/>',
    '<item x="1" h="1"/><item x="0"/>',
  );
  await writeFixture("NamedFilter.xlsx");
  await open("NamedFilter.xlsx");
  await tab("Printed copies");
  await label("Copy pivot").selectOption("0");
  await tab("Pivot 1");
  assert.equal(await label("B4").inputValue(), "1650");
  await home();
  console.log(
    "Named table, offset source, totals exclusion, single and multiple page filters, defined range and bounded native re-export passed",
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
  const sales = {
    name: "Jobs",
    cells: {},
    styles: {},
    chart: "",
    widths: [20, 18, 18],
  };
  [
    ["Product", "Sales", "Copies"],
    ["Books", 200, 100],
    ["Labels", 900, 450],
    ["Books", 400, 100],
  ].forEach((row, y) =>
    row.forEach((v, x) => {
      const k = "ABC"[x] + (y + 1);
      sales.cells[k] = v;
      sales.styles[k] = y
        ? { background: y % 2 ? "#edf6f4" : "#ffffff" }
        : { fontWeight: "bold", color: "#ffffff", background: "#185c55" };
    }),
  );
  fs.writeFileSync(
    path.join(dir, "Sales.omega"),
    JSON.stringify({ name: "Sales", type: 1, data: [sales] }),
  );
  await open("Sales.omega");
  await tab("Jobs");
  await click("Pivot table");
  await click("Add value");
  assert.equal(await label("Operation 2").inputValue(), "Average");
  await click("Add value");
  await label("Field 3").selectOption("2");
  await label("Operation 3").selectOption("Sum");
  await click("Add value");
  await label("Operation 4").selectOption("Count");
  if (!native && process.env.OMEGA_CAPTURE)
    await p.screenshot({ path: path.join(dir, "values.png") });
  await click("Create pivot");
  const check = async (cells) => {
    for (const [k, v] of Object.entries(cells))
      assert.equal(await label(k).inputValue(), String(v), k);
  };
  await check({
    B1: "Sum of Sales",
    C1: "Average of Sales",
    D1: "Sum of Copies",
    E1: "Count of Sales",
    B2: 600,
    C2: 300,
    D2: 200,
    E2: 2,
    B4: 1500,
    C4: 500,
    D4: 650,
    E4: 3,
  });
  const metrics = await save("XLSX + native PivotTables", "Sales-Analysis");
  const tableXml = await metrics
    .file("xl/pivotTables/pivotTable1.xml")
    .async("string");
  assert.match(tableXml, /<colFields count="1"><field x="-2"/);
  assert.match(tableXml, /<dataFields count="4">/);
  assert.match(
    tableXml,
    /<dataField name="Sum of Copies" fld="2" subtotal="sum"/,
  );
  await home();
  await open("Sales-Analysis.xlsx");
  await tab("Jobs");
  await label("B2").fill("500");
  await label("B2").blur();
  await tab("Pivot 1");
  await click("Refresh pivot");
  await check({ B4: 1800, C4: 600, D4: 650, E4: 3 });
  await tab("Excel Pivot 1");
  await label("Copy pivot").selectOption("0");
  await tab("Pivot 2");
  await check({ B4: 1800, C4: 600, D4: 650, E4: 3 });
  await click("Edit pivot");
  await label("Remove value 4").click();
  await label("Operation 2").selectOption("Max");
  await field("Order").selectOption("Largest");
  await click("Update pivot");
  await check({ C1: "Max of Sales", C2: 500, C4: 900, D4: 650, E1: "" });
  await click("Slicers");
  await p.locator(".slice10").getByText("Labels", { exact: true }).click();
  await click("Apply slicers");
  await check({ A2: "Labels", B3: 900, C3: 900, D3: 450 });
  await home();
  const pivotPath = "xl/pivotTables/pivotTable1.xml";
  metrics.file(
    pivotPath,
    tableXml
      .replace(
        '<rowFields count="1"><field x="0"/>',
        '<rowFields count="2"><field x="0"/><field x="-2"/>',
      )
      .replace('<colFields count="1"><field x="-2"/></colFields>', "")
      .replace('dataCaption="Values"', 'dataCaption="Values" dataOnRows="1"'),
  );
  fs.writeFileSync(
    path.join(dir, "RowValues.xlsx"),
    await metrics.generateAsync({ type: "nodebuffer" }),
  );
  await open("RowValues.xlsx");
  await tab("Excel Pivot 1");
  await label("Copy pivot").selectOption("0");
  await tab("Pivot 2");
  await check({ B4: 1500, C4: 500, D4: 650, E4: 3 });
  await home();
  metrics.file(
    pivotPath,
    tableXml.replace('fld="2" subtotal="sum"', 'fld="99" subtotal="sum"'),
  );
  fs.writeFileSync(
    path.join(dir, "InvalidValues.xlsx"),
    await metrics.generateAsync({ type: "nodebuffer" }),
  );
  await open("InvalidValues.xlsx");
  await tab("Excel Pivot 1");
  assert.equal(await label("Copy pivot").count(), 0);
  await check({ B4: 1500, C4: 500, D4: 650, E4: 3 });
  await home();
  console.log(
    "Four pivot values, weighted totals, native and Omega reopen, source edits, removal and filtered refresh passed",
  );
  const matrix = {
    name: "Production",
    cells: {},
    styles: {},
    widths: [21, 19, 18, 19],
    chart: "",
  };
  [
    ["Product", "Sales", "Copies", "Press"],
    ["Books", 100, 50, "Digital"],
    ["Labels", 300, 90, "Offset"],
    ["Books", 200, 30, "Digital"],
    ["Books", 100, 20, "Offset"],
    ["Labels", 200, 60, "Digital"],
    ["Cards", 100, 50, "Digital"],
  ].forEach((row, y) =>
    row.forEach((v, x) => {
      const k = "ABCD"[x] + (y + 1);
      matrix.cells[k] = v;
      matrix.styles[k] = y
        ? { background: y % 2 ? "#edf6f4" : "#ffffff" }
        : { fontWeight: "bold", color: "#ffffff", background: "#185c55" };
    }),
  );
  fs.writeFileSync(
    path.join(dir, "Press.omega"),
    JSON.stringify({ name: "Press", type: 1, data: [matrix] }),
  );
  await open("Press.omega");
  await tab("Production");
  await click("Pivot table");
  await field("column").selectOption("3");
  await field("Calculate").selectOption("Average");
  await click("Add value");
  await label("Field 2").selectOption("2");
  await label("Operation 2").selectOption("Sum");
  await click("Create pivot");
  await check({
    B1: "Digital · Average of Sales",
    C1: "Digital · Sum of Copies",
    D1: "Offset · Average of Sales",
    E1: "Offset · Sum of Copies",
    B2: 150,
    C2: 80,
    D2: 100,
    E2: 20,
    D4: "",
    E4: "",
    B5: 150,
    C5: 190,
    D5: 200,
    E5: 110,
  });
  if (!native && process.env.OMEGA_CAPTURE)
    await p.screenshot({ path: path.join(dir, "matrix.png") });
  const grouped = await save("XLSX + native PivotTables", "Press-Analysis");
  const groupedXml = await grouped.file(pivotPath).async("string");
  assert.match(
    groupedXml,
    /<location ref="A1:E7" firstHeaderRow="1" firstDataRow="3"/,
  );
  assert.match(
    groupedXml,
    /<colFields count="2"><field x="3"\/><field x="-2"\/><\/colFields><colItems count="4">/,
  );
  assert.equal(groupedXml.match(/<i i="1" r="1">/g).length, 2);
  await home();
  await open("Press-Analysis.xlsx");
  await tab("Excel Pivot 1");
  await check({
    B2: "Digital",
    D2: "Offset",
    B3: "Average of Sales",
    E3: "Sum of Copies",
    B7: 150,
    E7: 110,
  });
  await label("Copy pivot").selectOption("0");
  await tab("Pivot 2");
  await check({
    B2: 150,
    C2: 80,
    D2: 100,
    E2: 20,
    D4: "",
    E4: "",
    B5: 150,
    C5: 190,
    D5: 200,
    E5: 110,
  });
  await tab("Pivot 1");
  await click("Edit pivot");
  await field("Order").selectOption("Largest");
  await click("Update pivot");
  await check({ A2: "Labels", B2: 200, D2: 300, A3: "Books" });
  await click("Edit pivot");
  await field("Order").selectOption("Source");
  await field("Calculate").selectOption("% of row total");
  await label("Operation 2").selectOption("% of grand total");
  await click("Update pivot");
  await check({
    B2: "75.00%",
    D2: "25.00%",
    C2: "26.67%",
    E2: "6.67%",
    B5: "60.00%",
    C5: "63.33%",
    D5: "40.00%",
    E5: "36.67%",
  });
  await click("Edit pivot");
  await field("Calculate").selectOption("% of column total");
  await click("Update pivot");
  await check({ B2: "50.00%", D2: "25.00%", B5: "100.00%", D5: "100.00%" });
  await click("Slicers");
  await p.locator(".slice10").getByText("Books", { exact: true }).click();
  await click("Apply slicers");
  await check({ B2: "100.00%", C2: "80.00%", D2: "100.00%", E2: "20.00%" });
  await save("XLSX with Omega reports", "Filtered-Press");
  await home();
  await open("Filtered-Press.xlsx");
  await tab("Production");
  await label("C2").fill("150");
  await label("C2").blur();
  await tab("Pivot 1");
  await click("Refresh pivot");
  await check({ B2: "100.00%", C2: "90.00%", D2: "100.00%", E2: "10.00%" });
  await home();
  console.log(
    "Grouped pivot values, weighted averages, empty groups, native copy, percentage bases, slicers and edited source refresh passed",
  );
}
