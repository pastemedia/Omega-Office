import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import Excel from "exceljs";
import JSZip from "jszip";
import { setTimeout as delay } from "node:timers/promises";

export async function optionalPricing(p, dir, native) {
  const file = path.join(dir, "Pricing example.xlsx"),
    out = path.join(dir, "Bundle pricing.xlsx");
  const book = new Excel.Workbook(),
    s = book.addWorksheet("Production");
  s.views = [{ showGridLines: false }];
  s.columns = [26, 17, 22, 21, 22].map((width) => ({ width }));
  s.addRow(["PRESS PRICING", "", "", "", ""]);
  s.addRow([
    "Edit blue cells",
    "Units",
    "5 per unit",
    "50 per bundle",
    "Before tax",
  ]);
  s.addRow(["Product", "Quantity", "Printing", "Packing", "Total"]);
  for (const [item, qty] of [
    ["Cards", 125],
    ["Booklets", 50],
    ["Invitations", 200],
  ]) {
    const n = s.rowCount + 1;
    s.addRow([
      item,
      qty,
      ...[
        "UnitCost(B" + n + ",)",
        "PackingCost(B" + n + ")",
        "SUM(C" + n + ":D" + n + ")",
      ].map((formula) => ({ formula, result: 999 })),
    ]);
  }
  s.addRow([
    "Grand total",
    ...["B", "C", "D", "E"].map((k) => ({
      formula: "SUM(" + k + "4:" + k + "6)",
      result: 999,
    })),
  ]);
  s.addRow([]);
  s.addRow([
    "Rate examples",
    "Quantity",
    "Default rate",
    "Zero rate",
    "Rate of 8",
  ]);
  s.addRow([
    "Test order",
    10,
    ...["", "0", "8"].map((rate) => ({
      formula: "UnitCost(B10," + rate + ")",
      result: 999,
    })),
  ]);
  s.eachRow((row) => {
    row.height = 26;
    row.eachCell((c, i) => {
      const head = [1, 3, 9].includes(row.number),
        edit = i === 2 && [4, 5, 6, 10].includes(row.number);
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
  await p.locator(".srTabs nav").getByText("Formulas", { exact: true }).click();
  await p
    .locator(".srStrip")
    .getByTitle("Workbook functions", { exact: true })
    .click();
  for (const [name, definition] of [
    ["UnitCost", "=LAMBDA(qty,rate,qty*IF(ISOMITTED(rate),5,rate))"],
    ["PackingCost", "=LAMBDA(qty,IF(qty<=0,0,50+PackingCost(qty-50)))"],
  ]) {
    await label("Function name").fill(name);
    await label("Function definition").fill(definition);
    await click("Add function");
  }
  const totals = async () => {
    for (const [id, n] of Object.entries({
      C4: 625,
      D4: 150,
      E7: 2275,
      C10: 50,
      D10: 0,
      E10: 80,
    }))
      await check(id, n);
  };
  await totals();
  await label("Project name").fill("Bundle pricing");
  const dl = native ? null : p.waitForEvent("download");
  await click("Export");
  await click("XLSX");
  if (dl) await (await dl).saveAs(out);
  for (let i = 0; i < 100 && !fs.existsSync(out); i++) await delay(100);
  const saved = await JSZip.loadAsync(fs.readFileSync(out));
  const names = await saved.file("xl/workbook.xml").async("string");
  assert.match(names, /_xlfn.ISOMITTED\(_xlpm.rate\)/);
  assert.match(names, /PackingCost\(_xlpm.qty-50\)/);
  assert.doesNotMatch(names, /HF\./);
  const xml = await saved.file("xl/worksheets/sheet1.xml").async("string");
  assert.match(xml, /UnitCost\(B4,\)/);
  await home();
  await open(out);
  await totals();
  await label("B4").fill("100");
  await label("A1").focus();
  await check("D4", 100);
  await check("E7", 2100);
  await home();
  console.log(
    "Recursive pricing and ISOMITTED creation, XLSX export, reopen and input edit passed",
  );
}
