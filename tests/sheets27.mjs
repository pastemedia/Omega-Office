import {worksheetFilter} from "./worksheetFilter.mjs";
import { tableEdits } from "./tableEdits.mjs";
import JSZip from "jszip";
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
  wb.addWorksheet("Reference").getCell("A1").value = "Lookup";
  s.addRows([
    [1, 2, 1, 10],
    [2, 4, 0, 9],
    [3, 8, 0, 11],
    [4, 16, 1, 16],
  ]);
  // The criteria columns constrain the same quantity field twice.
  s.getRow(7).values = ["Region", "Qty", "Price"];
  s.getRow(8).values = ["North", 2, 5];
  s.getCell("B8").note = "Editable quantity";
  s.getRow(9).values = ["Northeast", 4, 10];
  s.getRow(10).values = ["South", 6, 15];
  s.getRow(11).values = ["West", 8, 20];
  s.getRow(13).values = ["Region", "Qty", "Qty"];
  s.getRow(14).values = ["N*", ">1", "<5"];
  s.getRow(15).values = ["South"];
  s.getRow(17).values = ["Region"];
  s.getRow(18).values = ["South"];
  s.getCell("N1").value = -1000;
  s.getCell("N2").value = 0;
  s.getCell("N3").value = 1210;
  s.addTable({
    name: "Orders",
    ref: "Q1",
    headerRow: true,
    totalsRow: false,
    columns: [{ name: "Qty" }, { name: "Unit price" }, { name: "Amount" }],
    rows: [
      [5, 10, { formula: "[@Qty]*[@[Unit price]]", result: 0 }],
      [
        7,
        20,
        {
          formula: "Orders[[#This Row],[Qty]]*Orders[[#This Row],[Unit price]]",
          result: 0,
        },
      ],
    ],
  });
  const bondDates = "DATE(2008,2,15),DATE(2017,11,15)";
  const firstCoupon =
    "DATE(2008,11,11),DATE(2021,3,1),DATE(2008,10,15),DATE(2009,3,1),0.0785,";
  const lastCoupon = "DATE(2008,2,7),DATE(2008,6,15),DATE(2007,10,15),0.0375,";
  const calendar = "DATE(2024,3,1),DATE(2026,8,31),2,1";
  for (const [k, formula] of Object.entries({
    E14: '_xlfn.XLOOKUP("West",A8:A11,B8:C11)',
    G14: "_xlfn.XLOOKUP(2,B1:C1,B2:C4)",
    H14: '_xlfn.XMATCH("nor*",A8:A11,2,-1)',
    E16: "_xlfn._xlws.SORT(B8:C10,2,-1,TRUE)",
    O8: "SUM(Orders[Amount])",
    O9: "SUM(Orders[[#Data],[Qty]:[Unit price]])",
    O10: 'SUM(INDIRECT("Orders[Amount]"))',
    O11: "ROWS(Orders[#All])",
    O5: 'SUM(INDIRECT("A1:A4"))',
    O6: 'INDIRECT("R[-2]C2",FALSE)',
    O7: 'INDIRECT("B"&A3)',
    O1: "LOOKUP(3.5,A1:A4,B1:B4)",
    O2: 'CONVERT(O1,"in","mm")',
    O3: "GESTEP(O2,200)",
    O4: "LOOKUP(3,A1:B4)",
    N7: "_xlfn.MODE.MULT(C1:C4)",
    N9: "ERROR.TYPE(1/0)",
    N10: "TYPE(A8)",
    N11: "N(TRUE())",
    N12: "PROB(A1:A4,N13:N16,2,4)",
    N13: "1/10",
    N14: "2/10",
    N15: "3/10",
    N16: "4/10",
    N4: 'VALUE("1,234.50")',
    N5: "PERMUT(10,B8)",
    N6: "_xlfn.BINOM.DIST.RANGE(60,0.75,48,50)",
    M1: "PRICE(" + bondDates + ",0.0575,0.065,100,2,0)",
    M2: "YIELD(" + bondDates + ",0.0575,M1,100,2,0)",
    M3: "DURATION(" + bondDates + ",0.0575,0.065,2)",
    M4: "MDURATION(" + bondDates + ",0.0575,0.065,2)",
    M5: "COUPNUM(" + calendar + ")",
    M6: "COUPDAYBS(" + calendar + ")",
    M7: "COUPDAYSNC(" + calendar + ")",
    M8: "COUPDAYS(" + calendar + ")",
    M9: "COUPPCD(" + calendar + ")-DATE(2024,2,29)",
    M10: "COUPNCD(" + calendar + ")-DATE(2024,8,31)",
    M11: "ACCRINTM(45000,45360,0.1,1000,2)",
    M12: "VDB(2400,300,10,0,1)",
    M13: "AMORLINC(2400,45000,45180,300,1,0.1,3)",
    M14: "IRR(N1:N3)",
    M15: "IFERROR(COUPDAYS(45000,45100,3),-1)",
    M16: "DOLLAR(-1234.555,2)",
    M17: "FIXED(1234.56,1,TRUE)",
    L12: "ODDFPRICE(" + firstCoupon + "0.0625,100,2,1)",
    L13: "ODDFYIELD(" + firstCoupon + "L12,100,2,1)",
    L14: "ODDLPRICE(" + lastCoupon + "0.0405,100,2,0)",
    L15: "ODDLYIELD(" + lastCoupon + "L14,100,2,0)",
    L16: "ACCRINT(DATE(2008,3,5),DATE(2008,8,31),DATE(2008,5,1),0.1,,2,0)",
    L4: "DISC(45000,45360,95,100,2)",
    L5: "INTRATE(45000,45360,80,100,2)",
    L6: "RECEIVED(45000,45360,90,0.1,2)",
    L7: "YIELDDISC(45000,45360,80,100,2)",
    L8: "PRICEDISC(45000,45360,0.1,100,2)",
    L9: "PRICEMAT(45000,45360,44820,0.1,0.05,2)",
    L10: "YIELDMAT(45000,45360,44820,0.1,L9,2)",
    L11: "IFERROR(PRICEMAT(45000,44900,44820,0.1,0.05),-1)",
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
    assert.equal(
      await p.getByLabel("M16", { exact: true }).inputValue(),
      "($1,234.56)",
    );
    assert.equal(
      await p.getByLabel("M17", { exact: true }).inputValue(),
      "1234.6",
    );
    for (const [k, v] of Object.entries({
      E14: 8,
      F14: 20,
      G14: 4,
      G15: 8,
      G16: 16,
      H14: 2,
      E16: 5,
      F16: 2,
      E18: 15,
      F18: 6,
      N7: 1,
      N8: 0,
      N9: 2,
      N10: 2,
      N11: 1,
      N12: 0.9,
      O8: 190,
      O9: 42,
      O10: 190,
      O11: 3,
      O5: 10,
      O6: 16,
      O7: 8,
      O1: 8,
      O2: 203.2,
      O3: 1,
      O4: 8,
      N4: 1234.5,
      N5: 90,
      N6: 0.18639015219557564,
      M1: 94.6343616213,
      M2: 0.065,
      M3: 7.4164846964,
      M4: 7.1830360255,
      M5: 5,
      M6: 1,
      M7: 183,
      M8: 184,
      M9: 0,
      M10: 0,
      M11: 100,
      M12: 480,
      M13: 240,
      M14: 0.1,
      M15: -1,
      L4: 0.05,
      L5: 0.25,
      L6: 100,
      L7: 0.25,
      L8: 90,
      L9: 115 / 1.05 - 5,
      L10: 0.05,
      L11: -1,
      L12: 113.59771747,
      L13: 0.0625,
      L14: 99.878286015,
      L15: 0.0405,
      L16: 15.555555556,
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
  const tab = (t) =>
    p.locator(".srTabs nav").getByText(t, { exact: true }).click();
  const action = (t) =>
    p.locator(".srStrip").getByTitle(t, { exact: true }).click();
  const label = (t) => p.getByLabel(t, { exact: true });
  const address = async (ref) => {
    await label("Go to cell").fill(ref);
    await label("Go to cell").press("Enter");
    await p.waitForFunction(
      (ref) =>
        document.querySelector('[aria-label="Go to cell"]').value === ref &&
        document.querySelector(".sheetGrid td.activeCell").dataset.cell ===
          ref.split(":")[0],
      ref,
    );
  };
  for (const t of ["File", "Insert", "Page Layout", "Review", "Help", "View"])
    await tab(t);
  await label("Gridlines").uncheck();
  await p.locator(".gridwrap.srNoGrid").waitFor();
  await action("Normal");
  await tab("Home");
  await address("B8:B11");
  await p.waitForFunction(
    () => document.querySelectorAll(".sheetGrid .inRange").length === 4,
  );
  await label("Cell font").selectOption("Georgia");
  await label("Cell font size").selectOption("14");
  await action("Wrap Text");
  await action("AutoSum");
  await p.waitForFunction(
    () => document.querySelector('[aria-label="B12"]').value === "=SUM(B8:B11)",
  );
  await label("Formula").fill("99");
  await p.getByTitle("Cancel entry").click();
  assert.equal(await label("Formula").inputValue(), "=SUM(B8:B11)");
  await label("Formula").fill("=SUM(B8:B11)+1");
  await p.getByTitle("Accept entry").click();
  await label("A12").focus();
  assert.equal(await label("B12").inputValue(), "21");
  await tab("Formulas");
  await label("Show formulas").check();
  assert.equal(await label("B12").inputValue(), "=SUM(B8:B11)+1");
  await label("Show formulas").uncheck();
  await label("Logical functions").selectOption("IF");
  assert.equal(await label("Formula").inputValue(), "=IF(");
  await label("Formula").press("Escape");
  await tab("Home");
  await tab("Insert");
  for (const [i, type] of ["Line", "Column", "Win/Loss"].entries()) {
    await action(type + " sparkline");
    await label("Data range").fill("B8:B11");
    await label("Destination cell").fill("D" + (8 + i));
    await click("Apply sparkline");
  }
  await label("D12").focus();
  await action("Icons");
  await p.locator(".wxIcons").getByTitle("Star", { exact: true }).click();
  const image = p.locator('.sheetGrid td[data-cell="D12"] .sheetPicture');
  await image.waitFor();
  await p.getByTitle("Chart type", { exact: true }).selectOption("Bar");
  const sparks = p.locator(".sheetGrid .miniTrend");
  assert.equal(await sparks.count(), 3);
  await p.screenshot({ path: path.join(dir, "Sparklines.png") });
  await tab("Page Layout");
  await tab("Review");
  await action("Statistics");
  await p
    .locator(".auditLink")
    .filter({ hasText: "1 pictures" })
    .first()
    .waitFor();
  await action("Check accessibility");
  const warning = p.locator(".auditLink").filter({ hasText: "needs alt text" });
  await warning.waitFor();
  await tab("Page Layout");
  const alt = "Star & quantity";
  await label("Picture alt text").fill(alt);
  await warning.waitFor({ state: "detached" });
  await p.getByTitle("Close audit").click();
  await tab("View");
  await address("B8:C10");
  await action("Zoom to selection");
  assert.equal(await label("Sheet zoom").inputValue(), "2");
  await action("100%");
  await tab("Page Layout");
  await label("Page margins").selectOption("0.25");
  await label("Print headings").check();
  await label("Print gridlines").check();
  await action("Preview");
  await p.locator(".paperScroll th").first().waitFor();
  assert.equal(await p.locator(".paperScroll .miniTrend").count(), 3);
  await click("Close preview");
  await tab("Formulas");
  await label("B12").focus();
  await address("A7:C11");
  await action("Create from selection");
  await address("B12");
  await action("Trace precedents");
  await p
    .locator(".auditPane")
    .getByText("Analysis!B8:B11", { exact: true })
    .waitFor();
  await p.locator(".auditLayer line").first().waitFor({ state: "attached" });
  await label("B8").focus();
  await action("Trace dependents");
  await p
    .locator(".auditPane")
    .getByText("Analysis!B12", { exact: true })
    .waitFor();
  await action("Remove arrows");
  await label("B12").focus();
  await action("Watch window");
  await click("Watch B12");
  await label("B8").fill("10");
  await p
    .locator(".auditPane strong")
    .getByText("29", { exact: true })
    .waitFor();
  assert.equal(await label("N5").inputValue(), "3628800");
  await label("B8").fill("2");
  await p.getByTitle("Close audit").click();
  await tab("Home");
  console.log(
    "Precedent ranges, dependent formulas and live watch updates passed",
  );
  await tab("View");
  const reference = p
    .locator(".sheetTabs")
    .getByText("Reference", { exact: true });
  await reference.click();
  await action("Hide sheet");
  await reference.waitFor({ state: "detached" });
  await label("Unhide sheet").selectOption("1");
  await reference.click();
  await action("Hide sheet");
  await tab("Review");
  await action("Show all notes");
  assert.equal(await p.locator(".chart").count(), 0);
  await p
    .locator(".auditLink")
    .filter({ hasText: "Editable quantity" })
    .click();
  await action("Show all notes");
  await address("B8");
  await action("Allow edit ranges");
  await address("C18");
  await action("Allow edit ranges");
  await action("Protect sheet");
  await action("Protect workbook");
  await p.getByTitle("New sheet", { exact: true }).click();
  assert.equal(await p.locator(".sheetTabs button").count(), 2);
  assert.equal(await label("B9").isEditable(), false);
  await label("B8").fill("7");
  assert.equal(await label("B12").inputValue(), "26");
  await label("B8").fill("2");
  await tab("Home");
  const dest = path.join(dir, "Regression.xlsx"),
    download = native ? null : p.waitForEvent("download");
  await click("Export");
  await click("XLSX");
  if (!native) await (await download).saveAs(dest);
  for (let i = 0; i < 100 && !fs.existsSync(dest); i++) await delay(100);
  const out = new Excel.Workbook();
  await out.xlsx.readFile(dest);
  const sheet = out.getWorksheet(1);
  const xml = await (
    await JSZip.loadAsync(fs.readFileSync(dest))
  )
    .file("xl/worksheets/sheet1.xml")
    .async("string");
  assert.equal((xml.match(/<x14:sparklineGroup\b/g) || []).length, 3);
  for (const type of ["line", "column", "stacked"])
    assert.ok(xml.includes('type="' + type + '"'));
  assert.match(xml, /<sheetProtection [^>]*sheet="1"/);
  const book = await (
    await JSZip.loadAsync(fs.readFileSync(dest))
  )
    .file("xl/workbook.xml")
    .async("string");
  assert.match(book, /<workbookProtection [^>]*lockStructure="1"/);
  assert.equal(out.getWorksheet(2).state, "hidden");
  for (const key of ["B8", "C18"])
    assert.equal(sheet.getCell(key).protection.locked, false);
  assert.ok(sheet.pageSetup.showGridLines && sheet.pageSetup.showRowColHeaders);
  assert.equal(sheet.pageSetup.margins.left, 0.25);
  const drawings = await (
    await JSZip.loadAsync(fs.readFileSync(dest))
  )
    .file("xl/drawings/drawing1.xml")
    .async("string");
  assert.doesNotMatch(drawings, /<xdr:oneCellAnchor[^>]*editAs/);
  assert.match(drawings, /<xdr:pic>/);
  assert.ok(drawings.includes('descr="Star &amp; quantity"'));
  assert.match(drawings, /<c:chart /);
  assert.equal(sheet.getImages().length, 1);
  assert.equal(sheet.getImages()[0].range.tl.nativeRow, 11);
  assert.equal(sheet.getImages()[0].range.tl.nativeCol, 3);
  assert.equal(sheet.getCell("E1").value.ref, "E1:F5");
  assert.equal(sheet.getCell("I1").value.ref, "I1:I5");
  assert.equal(sheet.getCell("I5").value, 2);
  for (const [key, ref] of Object.entries({
    E14: "E14:F14",
    G14: "G14:G16",
    E16: "E16:F18",
  })) {
    assert.equal(sheet.getCell(key).value.ref, ref);
    assert.equal(sheet.getCell(key).formula, s.getCell(key).formula);
  }
  assert.equal(sheet.getCell("H14").formula, s.getCell("H14").formula);
  assert.equal(sheet.getCell("F14").value, 20);
  assert.equal(sheet.getCell("G16").value, 16);
  assert.equal(sheet.getCell("F18").value, 6);
  for (const k of ["B8", "B9", "B10", "B11"]) {
    assert.equal(sheet.getCell(k).font.name, "Georgia");
    assert.equal(sheet.getCell(k).font.size, 14);
    assert.ok(sheet.getCell(k).alignment.wrapText);
  }
  assert.equal(sheet.getCell("B12").result, 21);
  assert.ok(out.definedNames.getRanges("Qty").ranges[0].endsWith("$B$8:$B$11"));
  for (const k of ["L12", "L13", "L14", "L15", "L16"]) {
    assert.equal(sheet.getCell(k).formula, s.getCell(k).formula);
  }
  assert.ok(Math.abs(sheet.getCell("L13").result - 0.0625) < 1e-9);
  assert.ok(Math.abs(sheet.getCell("L15").result - 0.0405) < 1e-9);
  console.log(
    "Irregular coupon prices, yields and accrued interest survived XLSX export",
  );
  assert.equal(sheet.getCell("M14").formula, "IRR(N1:N3)");
  assert.ok(Math.abs(sheet.getCell("M2").result - 0.065) < 1e-9);
  assert.equal(sheet.getCell("M16").result, "($1,234.56)");
  console.log(
    "Bond pricing, coupon calendars, return, depreciation, formatted text and named columns passed",
  );
  console.log(
    "Sheets ribbon, formula accept and cancel, AutoSum and XLSX range formatting passed",
  );
  assert.equal(sheet.getCell("K1").formula, 'DSUM(A7:C11,"Qty",A13:C15)');
  assert.equal(sheet.getCell("K1").result, 12);
  assert.equal(
    sheet.getCell("N6").formula,
    "_xlfn.BINOM.DIST.RANGE(60,0.75,48,50)",
  );
  for (const [k, value] of Object.entries({ O1: 8, O2: 203.2, O3: 1, O4: 8 })) {
    assert.equal(sheet.getCell(k).formula, s.getCell(k).formula);
    assert.ok(Math.abs(sheet.getCell(k).result - value) < 1e-9);
  }
  for (const [k, value] of Object.entries({ O5: 10, O6: 16, O7: 8 })) {
    assert.equal(sheet.getCell(k).formula, s.getCell(k).formula);
    assert.equal(sheet.getCell(k).result, value);
  }
  assert.ok(sheet.getTable("Orders"));
  assert.equal(
    sheet.getCell("S2").formula,
    "[[#This Row],[Qty]]*[[#This Row],[Unit price]]",
  );
  for (const [k, v] of Object.entries({ O8: 190, O9: 42, O10: 190, O11: 3 })) {
    assert.equal(sheet.getCell(k).formula, s.getCell(k).formula);
    assert.equal(sheet.getCell(k).result, v);
  }
  console.log(
    "Structured table references, calculated rows and native XLSX table passed",
  );
  console.log("INDIRECT source formulas and XLSX cached values passed");
  console.log(
    "LOOKUP, CONVERT and GESTEP formulas and cached XLSX results passed",
  );
  assert.equal(sheet.getCell("N5").result, 90);
  assert.equal(sheet.getCell("N7").value.ref, "N7:N8");
  for (const k of ["N7", "N9", "N10", "N11", "N12"])
    assert.equal(sheet.getCell(k).formula, s.getCell(k).formula);
  console.log(
    "MODE.MULT spill, PROB, ERROR.TYPE, TYPE and N survived XLSX export",
  );
  await home();
  await open("Regression.xlsx");
  await check();
  console.log("VALUE, PERMUT and BINOM.DIST.RANGE passed XLSX round trip");
  console.log(
    "XLOOKUP spills, wildcard XMATCH and horizontal SORT survived XLSX export and reopen",
  );
  assert.equal(await reference.count(), 0);
  assert.equal(await label("B9").isEditable(), false);
  assert.ok(await label("B8").isEditable());
  assert.ok(await label("C18").isEditable());
  await tab("Review");
  await action("Unprotect workbook");
  await action("Unprotect sheet");
  assert.ok(await label("B9").isEditable());
  console.log(
    "Sheet protection, editable cells, notes, hidden sheets and workbook structure passed",
  );
  await image.waitFor();
  assert.equal(await image.getAttribute("alt"), alt);
  console.log(
    "Picture descriptions, accessibility review, workbook statistics and zoom to selection passed",
  );
  await tab("Insert");
  assert.equal(
    await p.getByTitle("Chart type", { exact: true }).inputValue(),
    "Bar",
  );
  console.log("Embedded picture and chart XLSX coexistence passed");
  assert.equal(await sparks.count(), 3);
  await tab("Page Layout");
  assert.ok(await label("Print headings").isChecked());
  assert.equal(await label("Page margins").inputValue(), "0.25");
  console.log(
    "Native XLSX sparklines, print headings, gridlines and margins passed",
  );
  await home();
  await tableEdits(p,dir,native);
  await worksheetFilter(p,dir,native);
  console.log("12 Excel database functions passed XLSX round trip");
  console.log("Excel regression and FREQUENCY round trip passed");
}
