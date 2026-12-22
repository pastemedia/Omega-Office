import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import Excel from "exceljs";
import JSZip from "jszip";
import { setTimeout as delay } from "node:timers/promises";

export async function spillOrders(p, dir, native) {
  const source = path.join(dir, "Batch source.xlsx"),
    out = path.join(dir, "Print batches.xlsx");
  const book = new Excel.Workbook(),
    s = book.addWorksheet("Press runs"),
    summary = book.addWorksheet("Summary");
  const formula = (formula) => ({ formula, result: 999 });
  s.addRow(["PRINT BATCHES", "", "", "", ""]);
  s.addRow(["Batch count", 3, "First run", 100, ""]);
  s.addRow(["Edit the blue cells to resize the print schedule."]);
  s.addRow(["", "Copies", "Sheets", "", ""]);
  s.addRow([
    "",
    formula("_xlfn.SEQUENCE(B2,1,D2,100)"),
    formula("_xlfn.ANCHORARRAY(B5)*2"),
    "Total copies",
    formula("SUM(_xlfn.ANCHORARRAY($B$5))"),
  ]);
  s.addRow(["", "", "", "Total sheets", formula("SUM(_xlfn.ANCHORARRAY(C5))")]);
  s.addRow(["", "", "", "Runs", formula("ROWS(_xlfn.ANCHORARRAY(B5))")]);
  s.addRow(["", "", "", "Average", formula("AVERAGE(_xlfn.ANCHORARRAY(B5))")]);
  s.addRow(["", "", "", "", ""]);
  s.addRow(["Labels", "", "", "", ""]);
  s.addRow([
    "Copies per run",
    formula("TRANSPOSE(_xlfn.ANCHORARRAY(B5))"),
    "",
    "",
    "",
  ]);
  summary.addRow(["PRODUCTION TOTALS", ""]);
  summary.addRow([
    "Copies",
    formula("SUM(_xlfn.ANCHORARRAY('Press runs'!$B$5))"),
  ]);
  for (const sheet of [s, summary]) {
    sheet.views = [{ showGridLines: false }];
    sheet.columns = [27, 15, 15, 20, 15].map((width) => ({ width }));
    sheet.eachRow((row) => {
      row.height = 26;
      row.eachCell((cell) => {
        const header = [1, 4, 10].includes(row.number);
        const edit = sheet === s && ["B2", "D2"].includes(cell.address);
        cell.font = {
          name: "Calibri",
          size: row.number === 1 ? 15 : 11,
          bold: header || edit,
          color: { argb: header ? "FFFFFFFF" : edit ? "FF005BCA" : "FF16433F" },
        };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: {
            argb: header
              ? "FF14544C"
              : edit
                ? "FFDDECFF"
                : row.number % 2
                  ? "FFF0F7F6"
                  : "FFFAFCFC",
          },
        };
        cell.alignment = {
          vertical: "middle",
          horizontal: typeof cell.value === "string" ? "left" : "right",
          indent: 1,
        };
      });
    });
  }
  await book.xlsx.writeFile(source);
  const open = (file) => p.locator("main>input").setInputFiles(file);
  const home = () => p.getByTitle("Home", { exact: true }).click();
  const label = (id) => p.getByLabel(id, { exact: true });
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const check = async (expected) => {
    for (const [id, val] of Object.entries(expected))
      assert.equal(
        (await label(id).inputValue()).replaceAll(",", ""),
        String(val),
        id,
      );
  };
  const resize = async (n) => {
    await label("B2").fill(String(n));
    await label("B2").blur();
  };
  await open(source);
  await check({
    B7: 300,
    C7: 600,
    E5: 600,
    E6: 1200,
    E7: 3,
    E8: 200,
    D11: 300,
  });
  await click("Formulas");
  await label("Range").fill("B5");
  await label("Range name").fill("BatchCopies");
  await label("Follow spilled range").check();
  await click("Define name");
  await label("E5").fill("=SUM(BatchCopies)");
  await label("E7").fill("=ROWS($B$5#)");
  await label("A13").fill("=BatchCopies");
  await label("B11").fill("=TRANSPOSE(BatchCopies)");
  await label("A1").focus();
  await check({ E5: 600, D11: 300 });
  await resize(4);
  const expanded = {
    B8: 400,
    C8: 800,
    E5: 1000,
    E6: 2000,
    E7: 4,
    E8: 250,
    E11: 400,
    A16: 400,
  };
  await check(expanded);
  await label("Project name").fill("Print batches");
  const dl = native ? null : p.waitForEvent("download");
  await click("Export");
  await click("XLSX");
  if (dl) await (await dl).saveAs(out);
  for (let i = 0; i < 100 && !fs.existsSync(out); i++) await delay(100);
  const z = await JSZip.loadAsync(fs.readFileSync(out));
  const xml = await z.file("xl/worksheets/sheet1.xml").async("string");
  for (const ref of ["B5:B8", "C5:C8", "B11:E11", "A13:A16"])
    assert.ok(xml.includes('ref="' + ref + '"'), ref);
  const workbook = await z.file("xl/workbook.xml").async("string");
  assert.match(
    workbook,
    /<definedName name="BatchCopies">_xlfn\.ANCHORARRAY\('Press runs'!\$B\$5\)<\/definedName>/,
  );
  assert.match(xml, /ROWS\(_xlfn\.ANCHORARRAY\(\$B\$5\)\)/);
  assert.match(xml, /SUM\(BatchCopies\)/);
  assert.match(xml, /TRANSPOSE\(BatchCopies\)/);
  assert.doesNotMatch(xml, /HF\.RESULT|ARRAYFORMULA|B5#/);
  const copy = new Excel.Workbook();
  await copy.xlsx.readFile(out);
  assert.equal(copy.worksheets[1].getCell("B2").result, 1000);
  assert.equal(copy.worksheets[0].getCell("C8").value, 800);
  await home();
  await open(out);
  await check(expanded);
  await resize(1);
  await check({
    A14: "",
    B6: "",
    C6: "",
    E5: 100,
    E6: 200,
    E7: 1,
    E8: 100,
    C11: "",
  });
  await resize(4);
  await check(expanded);
  await label("E8").fill("=MAX(B5#)");
  await label("A1").focus();
  await check({ E8: 400 });
  await resize(2);
  await check({ E8: 200, E5: 300, E6: 600 });
  await home();
  console.log(
    "Named and direct spill references, arithmetic, cross-sheet totals, ANCHORARRAY caches, XLSX reopen and resize passed",
  );
}
