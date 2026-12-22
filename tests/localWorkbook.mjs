import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import Excel from "exceljs";
import { setTimeout as delay } from "node:timers/promises";
export async function localWorkbook(p, dir, native) {
  const file = path.join(dir, "Local names.xlsx"),
    out = path.join(dir, "Repriced.xlsx");
  const book = new Excel.Workbook(),
    sheet = book.addWorksheet("Press");
  sheet.getCell("A1").value = 50;
  sheet.getCell("B1").value = 12;
  sheet.getCell("A2").value = 3;
  sheet.getCell("B2").value = 7;
  const examples = [
    [
      "E1",
      "_xlfn.MAP(A1:A2,B1:B2,_xlfn.LAMBDA(_xlpm.qty,_xlpm.rate,_xlpm.qty*_xlpm.rate))",
      600,
      960,
    ],
    [
      "F1",
      "_xlfn.BYROW(A1:B2,_xlfn.LAMBDA(_xlpm.line,SUM(_xlpm.line)))",
      62,
      92,
    ],
    [
      "E3",
      "_xlfn.BYCOL(A1:B2,_xlfn.LAMBDA(_xlpm.group,SUM(_xlpm.group)))",
      53,
      83,
    ],
    [
      "E4",
      "_xlfn.SCAN(0,A1:B2,_xlfn.LAMBDA(_xlpm.acc,_xlpm.n,_xlpm.acc+_xlpm.n))",
      50,
      80,
    ],
    [
      "E6",
      "_xlfn.REDUCE(0,A1:B2,_xlfn.LAMBDA(_xlpm.acc,_xlpm.n,_xlpm.acc+_xlpm.n))",
      72,
      102,
    ],
    [
      "E7",
      "_xlfn.MAKEARRAY(2,2,_xlfn.LAMBDA(_xlpm.ri,_xlpm.ci,_xlpm.ri*_xlpm.ci))",
      1,
      1,
    ],
    [
      "C1",
      "_xlfn.LET(_xlpm.qty,A1,_xlpm.rate,B1,_xlpm.qty*_xlpm.rate)",
      600,
      960,
    ],
    [
      "C2",
      "_xlfn.LAMBDA(_xlpm.cost,ROUND(_xlpm.cost*1.12,2))(C1)",
      672,
      1075.2,
    ],
    [
      "C3",
      "_xlfn.LET(_xlpm.fee,_xlfn.LAMBDA(_xlpm.n,_xlpm.n*2),_xlpm.fee(A1)+_xlpm.fee(B1))",
      124,
      184,
    ],
    ["C4", '_xlfn.LET(total,C1,"total "&total)', "total 600", "total 960"],
    ["C5", "_xlfn.LET(_xlpm.n,3,_xlfn.SEQUENCE(_xlpm.n,2))", 1, 1],
  ];
  for (const [id, formula] of examples)
    sheet.getCell(id).value = { formula, result: 999 };
  await book.xlsx.writeFile(file);
  const home = () => p.getByTitle("Home", { exact: true }).click();
  const open = (f) => p.locator("main>input").setInputFiles(f);
  const label = (t) => p.getByLabel(t, { exact: true });
  const check = async (index) => {
    for (const row of examples)
      assert.equal(
        (await label(row[0]).inputValue()).replaceAll(",", ""),
        String(row[index]),
        row[0],
      );
    for (const [id, expected] of Object.entries({
      E2: 21,
      F2: 10,
      F3: 19,
      F5: index === 2 ? 72 : 102,
      F8: 4,
    }))
      assert.equal(await label(id).inputValue(), String(expected), id);
    assert.equal(await label("D7").inputValue(), "6");
  };
  await open(file);
  await check(2);
  await label("A1").fill("80");
  await label("B1").focus();
  await check(3);
  await label("Project name").fill("Repriced");
  const dl = native ? null : p.waitForEvent("download");
  for (const t of ["Export", "XLSX"])
    await p.getByText(t, { exact: true }).first().click();
  if (dl) await (await dl).saveAs(out);
  for (let i = 0; i < 100 && !fs.existsSync(out); i++) await delay(100);
  const saved = new Excel.Workbook();
  await saved.xlsx.readFile(out);
  for (const [id, f, , expected] of examples) {
    const cell = saved.worksheets[0].getCell(id);
    assert.equal(cell.result, expected);
    if (id !== "C4") assert.equal(cell.formula, f);
  }
  for (const range of ["E1:E2", "F1:F2", "E3:F3", "E4:F5", "E7:F8"])
    assert.equal(
      saved.worksheets[0].getCell(range.split(":")[0]).value.ref,
      range,
    );
  assert.equal(saved.worksheets[0].getCell("C5").value.ref, "C5:D7");
  await home();
  await open(out);
  await check(3);
  await home();
  console.log(
    "XLSX six array helpers, local names, inline and local LAMBDA, recalculated caches and array reopen passed",
  );
}
