import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import Excel from "exceljs";
import JSZip from "jszip";
import { setTimeout as delay } from "node:timers/promises";
export async function trimOrders(p, dir, native) {
  const source = path.join(dir, "Incoming jobs.xlsx"),
    out = path.join(dir, "Print queue.xlsx");
  const book = new Excel.Workbook(),
    s = book.addWorksheet("Queue");
  s.views = [{ showGridLines: false }];
  s.columns = [6, 22, 15, 6, 6, 22, 15, 6, 20, 16].map((width) => ({ width }));
  s.getCell("B1").value = "PRESS ROOM";
  s.getCell("F1").value = "LIVE QUEUE";
  s.getCell("I1").value = "SUMMARY";
  for (const col of ["B", "F"]) {
    s.getCell(col + "2").value = "Job";
  }
  s.getCell("C2").value = s.getCell("G2").value = "Copies";
  s.getCell("B4").value = "Posters";
  s.getCell("C4").value = 350;
  s.getCell("B5").value = "Booklets";
  s.getCell("C5").value = 125;
  s.getCell("I3").value = "Total copies";
  s.getCell("I4").value = "Queue rows";
  s.getCell("F3").value = { formula: "_xlfn.TRIMRANGE(A3:D12)", result: "old" };
  s.getCell("J3").value = { formula: "SUM(_xlfn.ANCHORARRAY(F3))", result: 99 };
  s.getCell("J4").value = {
    formula: "ROWS(_xlfn.TRIMRANGE(A3:D12))",
    result: 99,
  };
  for (let i = 1; i <= 12; i++) {
    s.getRow(i).height = i === 1 ? 34 : 24;
    for (const col of ["B", "C", "F", "G", "I", "J"]) {
      const cell = s.getCell(col + i),
        data = "BC".includes(col);
      cell.font = {
        name: "Calibri",
        size: 11,
        bold: i <= 2 || col === "J",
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
  await check({ F3: "Posters", G4: 125, J3: 475, J4: 2 });
  await edit("F3", "=A3.:.D12");
  await edit("B6", "Cards");
  await edit("C6", "225");
  const expanded = { F5: "Cards", G5: 225, J3: 700, J4: 3 };
  await check(expanded);
  await label("Project name").fill("Print queue");
  const dl = native ? null : p.waitForEvent("download");
  await click("Export");
  await click("XLSX");
  if (dl) await (await dl).saveAs(out);
  for (let i = 0; i < 100 && !fs.existsSync(out); i++) await delay(100);
  const z = await JSZip.loadAsync(fs.readFileSync(out));
  const xml = await z.file("xl/worksheets/sheet1.xml").async("string");
  assert.match(xml, /_xlfn\.TRIMRANGE\(A3:D12,3,3\)/);
  assert.match(xml, /ref="F3:G5"/);
  assert.doesNotMatch(xml, /HF\.RESULT|A3\.:\.D12/);
  const copy = new Excel.Workbook();
  await copy.xlsx.readFile(out);
  assert.equal(copy.worksheets[0].getCell("J3").result, 700);
  await home();
  await open(out);
  await check(expanded);
  await edit("C6", "");
  await edit("B6", "");
  await check({ F5: "", G5: "", J3: 475, J4: 2 });
  await home();
  console.log(
    "TRIMRANGE import, editable trim reference, dependent totals, XLSX caches and resize after reopen passed",
  );
}
