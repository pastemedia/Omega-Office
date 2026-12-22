import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import Excel from "exceljs";
import { setTimeout as delay } from "node:timers/promises";
export async function sampleBook(p, dir, native) {
  const source = path.join(dir, "Sampling.xlsx"),
    out = path.join(dir, "Sampling results.xlsx");
  const book = new Excel.Workbook(),
    s = book.addWorksheet("Runs");
  s.getCell("A1").value = 2;
  s.getCell("A2").value = "ＡＢＣ　ガパ";
  for (const [key, formula] of Object.entries({
    B1: "_xlfn.RANDARRAY(A1,2,7,7,TRUE)",
    D1: "SUM(_xlfn.ANCHORARRAY(B1))",
    D2: "ASC(A2)",
    D3: "_xlfn.DBCS(D2)",
    D4: "JIS(D2)",
    D5: "ROUND(_xlfn.ERF.PRECISE(1)*1E+6,0)",
    D6: "ROUND(_xlfn.ERFC.PRECISE(8)*1E+32,0)",
  }))
    s.getCell(key).value = { formula, result: 99 };
  await book.xlsx.writeFile(source);
  const open = (file) => p.locator("main>input").setInputFiles(file);
  const label = (id) => p.getByLabel(id, { exact: true });
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const home = () => p.getByTitle("Home", { exact: true }).click();
  const check = async (n) => {
    for (const [k, v] of Object.entries({
      D1: 14 * n,
      D2: "ABC ｶﾞﾊﾟ",
      D3: "ＡＢＣ　ガパ",
      D4: "ＡＢＣ　ガパ",
      D5: 842701,
      D6: 1122,
      ["C" + n]: 7,
    }))
      assert.equal(await label(k).inputValue(), String(v), k);
  };
  await open(source);
  await check(2);
  await label("A1").fill("3");
  await label("A1").blur();
  await check(3);
  await label("Project name").fill("Sampling results");
  const dl = native ? null : p.waitForEvent("download");
  await click("Export");
  await click("XLSX");
  if (dl) await (await dl).saveAs(out);
  for (let i = 0; i < 100 && !fs.existsSync(out); i++) await delay(100);
  const copy = new Excel.Workbook();
  await copy.xlsx.readFile(out);
  const cell = (k) => copy.worksheets[0].getCell(k);
  assert.equal(cell("B1").formula, "_xlfn.RANDARRAY(A1,2,7,7,TRUE)");
  assert.equal(cell("B1").value.ref, "B1:C3");
  assert.equal(cell("D1").result, 42);
  assert.equal(cell("D6").result, 1122);
  assert.match(cell("D3").formula, /_xlfn\.DBCS/);
  assert.match(cell("D6").formula, /_xlfn\.ERFC\.PRECISE/);
  await home();
  await open(out);
  await check(3);
  await label("A1").fill("1");
  await label("A1").blur();
  await check(1);
  assert.equal(await label("C3").inputValue(), "");
  await home();
  console.log(
    "XLSX sampling, resize, Japanese width, uppercase exponents, precise functions and reopen passed",
  );
}
