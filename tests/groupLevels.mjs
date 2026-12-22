import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import Excel from "exceljs";
import JSZip from "jszip";
import { setTimeout as delay } from "node:timers/promises";
export async function groupLevels(p, dir, native) {
  const source = path.join(dir, "Press register.xlsx"),
    out = path.join(dir, "Plant subtotals.xlsx");
  const book = new Excel.Workbook(),
    s = book.addWorksheet("Plants");
  s.views = [{ showGridLines: false }];
  s.columns = [17, 17, 14, 14, 14, 13, 15, 16, 16, 16].map((width) => ({
    width,
  }));
  s.getCell("A1").value = "PRESS LOG";
  s.getCell("H1").value = "BY FORMAT";
  s.getCell("A11").value = "BY PLANT";
  const rows = [
    ["Line", "Format", "Plant", "Shift", "Copies"],
    ["Art", "Card", "North", "Day", 100],
    ["Art", "Card", "North", "Night", 200],
    ["Art", "Flyer", "South", "Day", 300],
    ["Books", "Guide", "North", "Day", 400],
    ["Books", "Guide", "South", "Day", 500],
  ];
  rows.forEach((row, i) => (s.getRow(i + 3).values = row));
  s.getCell("H3").value = {
    formula: "_xlfn.GROUPBY(A3:B8,E3:E8,SUM,3,-2)",
    result: "stale",
  };
  s.getCell("A12").value = {
    formula: "_xlfn.PIVOTBY(A3:B8,C3:D8,E3:E8,SUM,3,2,1,2,1)",
    result: "stale",
  };
  for (let i = 1; i <= 20; i++) {
    s.getRow(i).height = i === 1 || i === 11 ? 30 : 21;
    for (const col of "ABCDEFGHIJ") {
      const cell = s.getCell(col + i);
      const data = i >= 3 && i <= 8 && col <= "E";
      const report =
        (i >= 3 && i <= 10 && col >= "H") || (i >= 12 && col <= "H");
      const title = (i === 1 && col !== "G") || (i === 11 && col <= "H");
      if (!data && !report && !title) continue;
      const header = i === 3 || i === 12 || i === 13;
      cell.font = {
        name: "Calibri",
        size: 11,
        bold: title || header,
        color: { argb: title ? "FFFFFFFF" : data ? "FF174E91" : "FF0B514A" },
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: {
          argb: title
            ? "FF103C45"
            : header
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
    H4: "Total",
    J4: 1500,
    I5: "Total",
    J5: 600,
    J8: 900,
    C12: "North",
    E13: "Total",
    E16: 300,
    G18: 500,
    H19: 1500,
  });
  await edit("B8", "Atlas");
  const expanded = {
    I9: "Atlas",
    J9: 500,
    I10: "Guide",
    J10: 400,
    H17: 500,
    H18: 400,
    E19: 400,
    G19: 500,
    H19: 900,
    E20: 700,
    G20: 800,
    H20: 1500,
  };
  await check(expanded);
  await label("Project name").fill("Plant subtotals");
  const dl = native ? null : p.waitForEvent("download");
  await click("Export");
  await click("XLSX");
  if (dl) await (await dl).saveAs(out);
  for (let i = 0; i < 100 && !fs.existsSync(out); i++) await delay(100);
  const z = await JSZip.loadAsync(fs.readFileSync(out));
  const xml = await z.file("xl/worksheets/sheet1.xml").async("string");
  assert.match(xml, /ref="H3:J10"/);
  assert.match(xml, /ref="A12:H20"/);
  assert.match(xml, /_xlfn\.PIVOTBY\(A3:B8,C3:D8,E3:E8,/);
  const copy = new Excel.Workbook();
  await copy.xlsx.readFile(out);
  assert.equal(copy.worksheets[0].getCell("H20").value, 1500);
  await home();
  await open(out);
  await check(expanded);
  await edit("B8", "Guide");
  await edit("D5", "Day");
  await edit("E8", "700");
  await check({
    J4: 1700,
    J8: 1100,
    J10: "",
    D13: "Total",
    D19: 700,
    F19: 1000,
    G19: 1700,
    H19: "",
    H20: "",
  });
  await home();
  console.log(
    "Nested GROUPBY and two-axis PIVOTBY subtotals, XLSX caches, reopen and resizing both axes passed",
  );
}
