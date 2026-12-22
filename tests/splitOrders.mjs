import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import Excel from "exceljs";
import JSZip from "jszip";
import { setTimeout as delay } from "node:timers/promises";

export async function splitOrders(p, dir, native) {
  const file = path.join(dir, "Order source.xlsx"),
    out = path.join(dir, "Press orders.xlsx");
  const book = new Excel.Workbook(),
    s = book.addWorksheet("Production");
  s.views = [{ showGridLines: false }];
  s.columns = [40, 18, 18, 17, 16].map((width) => ({ width }));
  s.addRow(["PRESS ORDERS", "", "", "", ""]);
  s.addRow(["Edit the blue cells", "", "", "", ""]);
  s.addRow(["Job ticket", "Job", "Stock", "Units", "Pack"]);
  const f = (formula) => ({
    formula: "_xlfn.TEXTSPLIT(" + formula + ")",
    result: "stale",
  });
  for (const input of [
    "Flyers|Silk|500|Flat",
    "Cards|Linen|250|Box",
    "Books|Matt|100|Wrap",
  ]) {
    s.addRow([input, f("A" + (s.rowCount + 1) + ',"|"'), "", "", ""]);
  }
  s.addRow(["", "", "", "", ""]);
  s.addRow(["", "", "", "", ""]);
  s.addRow(["Batch import", "Job", "Stock", "Units", "Pack"]);
  s.addRow([
    "Tags:Kraft:40/Labels:Gloss:80:Flat",
    f('A10,":","/",FALSE,0,"Loose"'),
    "",
    "",
    "",
  ]);
  s.addRow(["", "", "", "", ""]);
  s.addRow(["", "", "", "", ""]);
  s.addRow(["Mixed separators", "Job", "Stock", "Units", "Pack"]);
  s.addRow(["Menus;Ivory,100;Box", f('A14,{",",";"}'), "", "", ""]);
  const cached = (formula) => ({ formula, result: "stale" });
  s.addRow([]);
  s.addRow(["Dispatch from batch", "Job", "Units", "Pack", ""]);
  s.addRow([
    "From batch above",
    cached(
      '_xlfn.CHOOSECOLS(_xlfn.TEXTSPLIT(A10,":","/",FALSE,0,"Loose"),1,3,4)',
    ),
    "",
    "",
    "",
  ]);
  s.addRow(["", "", "", "", ""]);
  s.addRow([]);
  s.addRow([
    "Number of labels",
    "First label",
    "Second label",
    "Third label",
    "Fourth label",
  ]);
  s.addRow([3, cached("TRANSPOSE(_xlfn.SEQUENCE(A21,1,101))"), "", "", ""]);
  s.addRow([]);
  s.addRow(["Stock list", "Unique stock", "", "Card stock", ""]);
  s.addRow([
    "Silk",
    cached("_xlfn._xlws.SORT(_xlfn.UNIQUE(A24:A27))"),
    "",
    cached('_xlfn._xlws.FILTER(A24:A27,A24:A27="Linen")'),
    "",
  ]);
  s.addRow(["Linen", "", "", "", ""]);
  s.addRow(["Silk", "", "", "", ""]);
  s.addRow(["Linen", "End of list", "", "End of list", ""]);
  s.eachRow((row) => {
    row.height = 26;
    row.eachCell((c, i) => {
      const head = [1, 3, 9, 13, 16, 20, 23].includes(row.number),
        edit =
          i === 1 && [4, 5, 6, 10, 14, 21, 24, 25, 26, 27].includes(row.number);
      c.font = {
        name: "Calibri",
        size: row.number === 1 ? 15 : 11,
        bold: head || row.number === 7,
        color: { argb: head ? "FFFFFFFF" : edit ? "FF004EAA" : "FF14344A" },
      };
      c.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: {
          argb: head
            ? "FF125B54"
            : edit
              ? "FFE5F2FF"
              : row.number === 7
                ? "FFD6EDE6"
                : "FFF3F7FA",
        },
      };
      c.alignment = {
        vertical: "middle",
        horizontal: i === 1 ? "left" : "right",
        indent: 1,
      };
    });
  });
  await book.xlsx.writeFile(file);
  const home = () => p.getByTitle("Home", { exact: true }).click();
  const open = (f) => p.locator("main>input").setInputFiles(f);
  const label = (t) => p.getByLabel(t, { exact: true });
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const check = async (id, n) =>
    assert.equal(
      (await label(id).inputValue()).replaceAll(",", ""),
      String(n),
      id,
    );
  await open(file);
  const verify = async () => {
    await label("B4").waitFor();
    for (const [key, value] of Object.entries({
      B4: "Flyers",
      E5: "Box",
      D6: "100",
      B10: "Tags",
      E10: "Loose",
      B11: "Labels",
      D11: "80",
      E11: "Flat",
      C14: "Ivory",
      E14: "Box",
      B17: "Tags",
      C18: "80",
      D17: "Loose",
      D18: "Flat",
      D21: "103",
      B24: "Linen",
      B25: "Silk",
      D25: "Linen",
    }))
      await check(key, value);
  };
  await verify();
  await label("Project name").fill("Press orders");
  const dl = native ? null : p.waitForEvent("download");
  await click("Export");
  await click("XLSX");
  if (dl) await (await dl).saveAs(out);
  for (let i = 0; i < 100 && !fs.existsSync(out); i++) await delay(100);
  const saved = await JSZip.loadAsync(fs.readFileSync(out));
  const xml = await saved.file("xl/worksheets/sheet1.xml").async("string");
  assert.match(xml, /_xlfn\.TEXTSPLIT\(A10/);
  assert.match(xml, /ref="B10:E11"/);
  for (const ref of ["B17:D18", "B21:D21", "B24:B25", "D24:D25"])
    assert.ok(xml.includes('ref="' + ref + '"'), ref);
  assert.doesNotMatch(xml, /stale|HF\.(SPLIT|RESULT)/);
  const wb = new Excel.Workbook();
  await wb.xlsx.readFile(out);
  assert.equal(wb.worksheets[0].getCell("E10").value, "Loose");
  await home();
  await open(out);
  await verify();
  const edit = async (value) => {
    await label("A10").fill(value);
    await label("A10").blur();
  };
  await edit("Cards:Matt");
  await check("C10", "Matt");
  await check("E10", "");
  await check("B11", "");
  await check("B18", "");
  await edit("Books:Silk:600:Box/Maps:Kraft:15");
  await check("B11", "Maps");
  await check("E11", "Loose");
  await check("C18", "15");
  await check("D18", "Loose");
  await label("A21").fill("4");
  await label("A21").blur();
  await check("E21", "104");
  await label("A26").fill("Matt");
  await label("A26").blur();
  await check("B26", "Silk");
  await check("B27", "End of list");
  console.log(
    "Nested TEXTSPLIT, TRANSPOSE, variable SEQUENCE, UNIQUE and FILTER range export and reopen passed",
  );
  await home();
  console.log(
    "TEXTSPLIT row and column delimiters, multiple delimiters, padding, cached XLSX, shrink and growth passed",
  );
}
