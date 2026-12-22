import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import Excel from "exceljs";
import JSZip from "jszip";
import { setTimeout as delay } from "node:timers/promises";
export async function groupReport(p, dir, native) {
  const source = path.join(dir, "Dispatch ledger.xlsx"),
    out = path.join(dir, "Dispatch report.xlsx");
  const book = new Excel.Workbook(),
    s = book.addWorksheet("Dispatch");
  s.views = [{ showGridLines: false }];
  s.columns = [18, 16, 12, 4, 18, 14, 4, 18, 12, 12, 12, 12].map((width) => ({
    width,
  }));
  for (const [col, title] of [
    ["A", "DISPATCH LOG"],
    ["E", "BY PRODUCT"],
    ["H", "BY SHIFT"],
  ])
    s.getCell(col + "1").value = title;
  const rows = [
    ["Product", "Shift", "Copies"],
    ["Cards", "Day", 125],
    ["Posters", "Day", 500],
    ["Cards", "Night", 75],
    ["Posters", "Night", 50],
    ["Cards", "Day", 100],
  ];
  rows.forEach((row, i) => (s.getRow(i + 2).values = row));
  s.getCell("E2").value = {
    formula:
      "_xlfn.GROUPBY(A2:A7,C2:C7,_xlfn.LAMBDA(_xlpm.qty,SUM(_xlpm.qty)),3,1,-2)",
    result: "stale",
  };
  s.getCell("H2").value = {
    formula: "_xlfn.PIVOTBY(A2:A7,B2:B7,C2:C7,SUM,3)",
    result: "stale",
  };
  s.getCell("E9").value = "Report rows";
  s.getCell("F9").value = { formula: "ROWS(_xlfn.ANCHORARRAY(E2))", result: 0 };
  for (let i = 1; i <= 9; i++) {
    s.getRow(i).height = i === 1 ? 34 : 24;
    for (const col of "ABCEFHIJKL") {
      const cell = s.getCell(col + i);
      const data = "ABC".includes(col);
      cell.font = {
        name: "Calibri",
        size: 11,
        bold: i <= 2 || i === 9,
        color: { argb: i === 1 ? "FFFFFFFF" : data ? "FF174E91" : "FF0B514A" },
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: {
          argb:
            i === 1
              ? "FF103C45"
              : i === 2
                ? "FFB6E5D6"
                : data
                  ? "FFEAF3FF"
                  : i % 2
                    ? "FFF1F8F6"
                    : "FFE6F3F0",
        },
      };
    }
  }
  await book.xlsx.writeFile(source);
  const open = (file) => p.locator("main>input").setInputFiles(file);
  const label = (id) => p.getByLabel(id, { exact: true });
  const home = () => p.getByTitle("Home", { exact: true }).click();
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const edit = async (id, value) => {
    await label(id).fill(value);
    await label(id).blur();
  };
  const check = async (expected) => {
    for (const [id, val] of Object.entries(expected))
      assert.equal(await label(id).inputValue(), String(val), id);
  };
  await open(source);
  await check({
    E2: "Product",
    E3: "Posters",
    F3: 550,
    E4: "Cards",
    F4: 300,
    F5: 850,
    F9: 4,
    H3: "Cards",
    I3: 225,
    J3: 75,
    K5: 850,
  });
  await edit("H2", "=PIVOTBY(A2:A7,B2:B7,C2:C7,SUM,3,1,1,1,-1)");
  await edit("A7", "Labels");
  await edit("B7", "Evening");
  const expanded = {
    E5: "Labels",
    F4: 200,
    F5: 100,
    F6: 850,
    F9: 5,
    I2: "Night",
    J2: "Evening",
    K2: "Day",
    H4: "Labels",
    J4: 100,
    L6: 850,
  };
  await check(expanded);
  await label("Project name").fill("Dispatch report");
  const dl = native ? null : p.waitForEvent("download");
  await click("Export");
  await click("XLSX");
  if (dl) await (await dl).saveAs(out);
  for (let i = 0; i < 100 && !fs.existsSync(out); i++) await delay(100);
  const z = await JSZip.loadAsync(fs.readFileSync(out));
  const xml = await z.file("xl/worksheets/sheet1.xml").async("string");
  assert.match(
    xml,
    /_xlfn\.GROUPBY\(A2:A7,C2:C7,_xlfn\.LAMBDA\(_xlpm\.x,SUM\(_xlpm\.x\)\)/,
  );
  assert.match(xml, /_xlfn\.PIVOTBY\(A2:A7,B2:B7,C2:C7,/);
  assert.match(xml, /ref="E2:F6"/);
  assert.match(xml, /ref="H2:L6"/);
  assert.doesNotMatch(xml, /HF\.RESULT/);
  const copy = new Excel.Workbook();
  await copy.xlsx.readFile(out);
  assert.equal(copy.worksheets[0].getCell("L6").value, 850);
  await home();
  await open(out);
  await check(expanded);
  await edit("A7", "Cards");
  await edit("B7", "Day");
  await edit("C7", "200");
  await check({
    F5: 950,
    F6: "",
    F9: 4,
    I2: "Night",
    J2: "Day",
    J3: 325,
    K5: 950,
    L6: "",
  });
  await home();
  console.log(
    "GROUPBY and PIVOTBY lambda import, sort, totals, spill resize, XLSX caches and recalculation after reopen passed",
  );
}
