import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import Excel from "exceljs";
import JSZip from "jszip";
import { setTimeout as delay } from "node:timers/promises";
export async function namedFunctions(p, dir, native) {
  const file = path.join(dir, "Function source.xlsx"),
    out = path.join(dir, "Press pricing.xlsx");
  const book = new Excel.Workbook();
  for (const name of ["Orders", "Estimates"]) {
    const s = book.addWorksheet(name);
    s.getCell("A1").value = name === "Orders" ? 10 : 30;
    s.getCell("A2").value = 3;
    s.getCell("B1").value = { formula: "LineTotal(A1,4)", result: 999 };
    s.getCell("C1").value = {
      formula: "_xlfn.MAP(A1:A2,DoubleQty)",
      result: 999,
    };
    s.getCell("D1").value = { formula: "RateList(2)", result: 999 };
    s.getCell("E1").value = { formula: "Discount(A1)", result: 999 };
  }
  book.definedNames.add("'Orders'!$A$1", "OrderQty");
  const zip = await JSZip.loadAsync(await book.xlsx.writeBuffer());
  const xml = "xl/workbook.xml";
  zip.file(
    xml,
    (await zip.file(xml).async("string")).replace(
      "</definedNames>",
      '<definedName name="LineTotal">_xlfn.LAMBDA(_xlpm.qty,_xlpm.rate,DoubleQty(_xlpm.qty)*_xlpm.rate)</definedName><definedName name="DoubleQty">_xlfn.LAMBDA(_xlpm.n,_xlpm.n*2)</definedName><definedName name="RateList">_xlfn.LAMBDA(_xlpm.n,_xlfn.SEQUENCE(2,1,_xlpm.n))</definedName></definedNames>',
    ),
  );
  fs.writeFileSync(file, await zip.generateAsync({ type: "nodebuffer" }));
  const home = () => p.getByTitle("Home", { exact: true }).click();
  const open = (f) => p.locator("main>input").setInputFiles(f);
  const label = (t) => p.getByLabel(t, { exact: true });
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const check = async (id, n) =>
    assert.equal(await label(id).inputValue(), String(n), id);
  const manager = async () => {
    await p
      .locator(".srTabs nav")
      .getByText("Formulas", { exact: true })
      .click();
    await p
      .locator(".srStrip")
      .getByTitle("Workbook functions", { exact: true })
      .click();
  };
  await open(file);
  await check("B1", 80);
  await check("C2", 6);
  await check("D2", 3);
  await manager();
  await label("Function name").fill("OrderQty");
  await label("Function definition").fill("=LAMBDA(amount,amount*0.9)");
  await click("Add function");
  await p.locator(".functionManager [role=alert]").waitFor();
  await label("Function name").fill("Discount");
  await label("Function definition").fill("=LAMBDA(amount,amount+)");
  await click("Add function");
  assert.match(
    await p.locator(".functionManager [role=alert]").innerText(),
    /parameters/,
  );
  await label("Function definition").fill("=LAMBDA(amount,amount*0.9)");
  await click("Add function");
  await check("E1", 9);
  await label("Manage function").selectOption("DoubleQty");
  await label("Function definition").fill("=LAMBDA(n,n*3)");
  await click("Update function");
  await check("B1", 120);
  await check("C2", 9);
  await click("Estimates");
  await check("B1", 360);
  await check("E1", 27);
  await label("Project name").fill("Press pricing");
  const dl = native ? null : p.waitForEvent("download");
  await click("Export");
  await click("XLSX");
  if (dl) await (await dl).saveAs(out);
  for (let i = 0; i < 100 && !fs.existsSync(out); i++) await delay(100);
  const saved = await JSZip.loadAsync(fs.readFileSync(out));
  const names = await saved.file(xml).async("string");
  assert.match(names, /name="DoubleQty">_xlfn.LAMBDA\(_xlpm.n,_xlpm.n\*3\)/);
  assert.match(names, /name="OrderQty"/);
  assert.match(names, /name="Discount"/);
  assert.match(
    await saved.file("xl/worksheets/sheet1.xml").async("string"),
    /ref="D1:D2"/,
  );
  await home();
  await open(out);
  await check("B1", 120);
  await check("C2", 9);
  await check("D2", 3);
  await check("E1", 9);
  await manager();
  await label("Manage function").selectOption("Discount");
  await click("Delete function");
  await click("Confirm deletion");
  await check("E1", "#NAME?");
  await home();
  console.log(
    "Workbook LAMBDA creation, update, deletion, forward calls, ranges, cross-sheet refresh and XLSX reopen passed",
  );
}
