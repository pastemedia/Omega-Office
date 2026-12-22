import JSZip from "jszip";
import Excel from "exceljs";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
export async function snapshotReport(p, dir, native = false) {
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const label = (t) => p.getByLabel(t, { exact: true });
  const home = () => p.getByTitle("Home", { exact: true }).click();
  const open = (name) =>
    p.locator("main>input").setInputFiles(path.join(dir, name));
  const save = async (label, name) => {
    const file = path.join(dir, name + ".xlsx");
    await p.getByLabel("Project name").fill(name);
    await click("Export");
    const dl = native ? null : p.waitForEvent("download");
    await click(label);
    if (dl) await (await dl).saveAs(file);
    for (let n = 0; n < 150 && !fs.existsSync(file); n++) await delay(100);
    return JSZip.loadAsync(fs.readFileSync(file));
  };
  const measures = `All counts = SUM([Units])
 First count = FIRSTNONBLANK([Day],[All counts])
 Latest count = LASTNONBLANK([Day],[All counts])
 Opening units = FIRSTNONBLANKVALUE([Day],SUM([Units]))
 Closing units = LASTNONBLANKVALUE([Day],[All counts])
 Last per product = SUMX(VALUES([Product]),[Closing units])`;
  const modelReport = {
    source: "Runs",
    related: "",
    relatedRef: "",
    many: 0,
    one: 0,
    ref: "A1:D10",
    group: 0,
    split: -1,
    filter: 2,
    match: '"verified"',

    measures,
  };
  const data = [
    {
      name: "Daily snapshots",
      cells: { A1: "Project" },
      widths: [16, ...Array(12).fill(22)],
      styles: {},
      chart: "",
      modelReport,
    },
    {
      name: "Runs",
      widths: [19, 21, 15, 16],
      cells: {},
      styles: {},
      formats: {},
      chart: "",
    },
  ];
  const orders = data[1];
  const rows = [
    ["Product", "Day", "Status", "Units"],
    ["Ivory", "2026-03-31", "Verified", null],
    ["Ivory", "2026-03-01", "Verified", 0],
    ["Ivory", "2026-03-14", "Verified", 40],
    ["Ivory", "2026-03-14", "Verified", 10],
    ["Silk", "2026-03-01", "Verified", 35],
    ["Silk", "2026-03-21", "Verified", 80],
    ["Silk", "2026-03-31", "Draft", 200],
    ["Kraft", "2026-03-01", "Verified", null],
    ["Ivory", "2026-02-28", "Verified", null],
  ];
  rows.forEach((row, i) =>
    row.forEach((v, j) => {
      const k = "ABCD"[j] + (i + 1);
      if (v != null) orders.cells[k] = v;
      if (j < 2) orders.formats[k] = "@";
      orders.styles[k] = !i
        ? { background: "#10725a", color: "#ffffff", fontWeight: "bold" }
        : {
            background: j === 3 ? "#e1f0fc" : i % 2 ? "#f3f8f7" : "#ffffff",
            color: j === 3 ? "#134d81" : "#1e3838",
          };
    }),
  );
  const name = "Stock history";
  fs.writeFileSync(
    path.join(dir, name + ".omega"),
    JSON.stringify({ name, type: 1, data }),
  );
  const tab = (t) =>
    p.locator(".sheetTabs").getByText(t, { exact: true }).click();
  async function refresh() {
    await click("Data");
    await click("Edit data model");
    assert.equal(await label("DAX measures").inputValue(), measures);
    p.once("dialog", (d) => d.accept());
    await click("Refresh report");
    await label("DAX measures").waitFor({ state: "detached" });
  }
  async function check(cells) {
    for (const [key, val] of Object.entries(cells))
      assert.equal(
        (await label(key).inputValue()).replaceAll(",", ""),
        String(val),
        key,
      );
  }
  await open(name + ".omega");
  await tab("Daily snapshots");
  await refresh();
  const initial = {
    A2: "Ivory",
    C2: "2026-03-01",
    D2: "2026-03-14",
    E2: 0,
    F2: 50,
    A3: "Silk",
    C3: "2026-03-01",
    D3: "2026-03-21",
    E3: 35,
    F3: 80,
    A4: "Kraft",
    C4: "",
    D4: "",
    E4: "",
    F4: "",
    A5: "Grand total",
    D5: "2026-03-21",
    E5: 35,
    F5: 80,
    G5: 130,
  };
  await check(initial);
  const zip = await save("XLSX with Omega reports", name);
  const xml = await zip.file("customXml/item1.xml").async("string");
  assert.match(xml, /FIRSTNONBLANKVALUE/);
  assert.match(xml, /LASTNONBLANKVALUE/);
  const copy = new Excel.Workbook();
  await copy.xlsx.readFile(path.join(dir, name + ".xlsx"));
  assert.equal(copy.getWorksheet("Daily snapshots").getCell("F2").value, 50);
  await home();
  await open(name + ".xlsx");
  await tab("Daily snapshots");
  await check(initial);
  await tab("Runs");
  await label("D2").fill("125");
  await label("D2").blur();
  await tab("Daily snapshots");
  await refresh();
  await check({
    ...initial,
    D2: "2026-03-31",
    F2: 125,
    D5: "2026-03-31",
    F5: 125,
    G5: 205,
  });
  await home();
  console.log(
    "DAX first and last nonblank dates and stock values, saved XLSX and refresh after missing count passed",
  );
}
