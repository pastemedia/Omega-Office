import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import Excel from "exceljs";
import JSZip from "jszip";
import { setTimeout as delay } from "node:timers/promises";

export async function functionScope(p, dir, native) {
  const file = path.join(dir, "Scope.xlsx"),
    out = path.join(dir, "Scoped prices.xlsx");
  const book = new Excel.Workbook();
  for (const name of ["Orders", "Special rates"]) {
    const s = book.addWorksheet(name);
    s.getCell("A1").value = 20;
    for (const [id, formula] of Object.entries({
      B1: "TierPrice(A1)",
      C1: "'Special rates'!TierPrice(A1)",
      D1: "Retail(A1)",
      E1: "_xlfn.MAP(A1:A2,TierPrice)",
      G1: "_xlfn.MAP(A1:A2,'Special rates'!TierPrice)",
      F1: "'Special rates'!TierList(A1)",
    }))
      s.getCell(id).value = { formula, result: 999 };
    s.getCell("A2").value = 30;
  }
  const zip = await JSZip.loadAsync(await book.xlsx.writeBuffer());
  const xml = "xl/workbook.xml";
  const definitions = [
    ["TierPrice", "_xlpm.n*2"],
    ["Retail", "TierPrice(_xlpm.n)+1"],
    ["TierPrice", "_xlpm.n*3", 1],
    ["TierList", "_xlfn.SEQUENCE(2,1,_xlpm.n)", 1],
  ]
    .map(
      ([name, expr, i]) =>
        '<definedName name="' +
        name +
        '"' +
        (i == null ? "" : ' localSheetId="' + i + '"') +
        ">_xlfn.LAMBDA(_xlpm.n," +
        expr +
        ")</definedName>",
    )
    .join("");
  zip.file(
    xml,
    (await zip.file(xml).async("string")).replace(
      "</sheets>",
      "</sheets><definedNames>" + definitions + "</definedNames>",
    ),
  );
  fs.writeFileSync(file, await zip.generateAsync({ type: "nodebuffer" }));
  const home = () => p.getByTitle("Home", { exact: true }).click();
  const open = (f) => p.locator("main>input").setInputFiles(f);
  const label = (t) => p.getByLabel(t, { exact: true });
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const tab = (t) =>
    p.locator(".srTabs nav").getByText(t, { exact: true }).click();
  const action = (t) =>
    p.locator(".srStrip").getByTitle(t, { exact: true }).click();
  const check = async (id, n) =>
    assert.equal(await label(id).inputValue(), String(n), id);
  const scope = async () => {
    await tab("Formulas");
    await action("Workbook functions");
    await label("Function scope").selectOption("sheet");
  };
  await open(file);
  await check("B1", 40);
  await check("C1", 60);
  await check("G2", 90);
  await check("E2", 60);
  await check("F2", 21);
  await click("Special rates");
  await check("B1", 60);
  await check("D1", 41);
  await check("E2", 90);
  await scope();
  await label("Manage function").selectOption("TierPrice");
  await label("Function definition").fill("=LAMBDA(n,n*4)");
  await click("Update function");
  await check("B1", 80);
  await check("E2", 120);
  await tab("View");
  await action("Switch sheet");
  await click("Move left");
  await label("New name").fill("O'Brien rates");
  await click("Rename worksheet");
  await check("G2", 120);
  await check("B1", 80);
  await label("Project name").fill("Scoped prices");
  const dl = native ? null : p.waitForEvent("download");
  await click("Export");
  await click("XLSX");
  if (dl) await (await dl).saveAs(out);
  for (let i = 0; i < 100 && !fs.existsSync(out); i++) await delay(100);
  const saved = await JSZip.loadAsync(fs.readFileSync(out));
  const names = await saved.file(xml).async("string");
  assert.match(
    names,
    /name="TierPrice" localSheetId="0">_xlfn.LAMBDA\(_xlpm.n,_xlpm.n\*4\)/,
  );
  assert.match(names, /name="TierPrice">_xlfn.LAMBDA\(_xlpm.n,_xlpm.n\*2\)/);
  await home();
  await open(out);
  await check("B1", 80);
  await check("F2", 21);
  await click("Orders");
  await check("B1", 40);
  await check("C1", 80);
  await check("G2", 120);
  await check("F2", 21);
  await scope();
  await label("Function name").fill("TierPrice");
  await label("Function definition").fill("=LAMBDA(n,n*5)");
  await click("Add function");
  await check("B1", 100);
  await check("C1", 80);
  await check("G2", 120);
  await label("Manage function").selectOption("TierPrice");
  await click("Delete function");
  await click("Confirm deletion");
  await check("B1", 40);
  await home();
  console.log(
    "Worksheet function scope, qualified calls, tab reorder, XLSX reopen and workbook fallback passed",
  );
}
