import JSZip from "jszip";
import Excel from "exceljs";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
export async function pairReport(p, dir, native = false) {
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
  const measures = `Net = SUM([Sales])
 Pairs = COUNTROWS(SUMMARIZE(Runs,[Product],[Region]))
 Priority = COALESCE(CALCULATE([Net],KEEPFILTERS(TREATAS({("Books","East"),("Cards","West")},[Product],[Region]))),0)
 Largest pair = MAXX(SUMMARIZE(Runs,[Product],[Region],"Pair sales",[Net]),[Pair sales])`;
  const modelReport = {
    source: "Runs",
    related: "",
    relatedRef: "",
    many: 0,
    one: 0,
    ref: "A1:D8",
    group: 0,
    split: 1,
    filter: 2,
    match: '"paid"',

    measures,
  };
  const data = [
    {
      name: "Product pairs",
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
    ["Product", "Region", "Stage", "Sales"],
    ["Books", "East", "Paid", 100],
    ["Books", "East", "Paid", 30],
    ["Books", "West", "Paid", 50],
    ["Cards", "East", "Paid", 20],
    ["Cards", "West", "Paid", 60],
    ["Cards", "West", "Open", 70],
    ["Books", "East", "Open", 10],
  ];
  rows.forEach((row, i) =>
    row.forEach((v, j) => {
      const k = "ABCD"[j] + (i + 1);
      orders.cells[k] = v;
      if (!j) orders.formats[k] = "@";
      orders.styles[k] = !i
        ? { background: "#10725a", color: "#ffffff", fontWeight: "bold" }
        : {
            background: j === 3 ? "#e1f0fc" : i % 2 ? "#f3f8f7" : "#ffffff",
            color: j === 3 ? "#134d81" : "#1e3838",
          };
    }),
  );
  const name = "Priority orders";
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
  await tab("Product pairs");
  await refresh();
  const initial = {
    A2: "Books",
    A3: "Cards",
    B2: 130,
    C2: 1,
    D2: 130,
    H2: 0,
    D3: 0,
    H3: 60,
    J4: 260,
    K4: 4,
    L4: 190,
    M4: 130,
  };
  await check(initial);
  const zip = await save("XLSX with Omega reports", name);
  const xml = await zip.file("customXml/item1.xml").async("string");
  assert.match(xml, /SUMMARIZE/);
  assert.match(xml, /TREATAS/);
  const copy = new Excel.Workbook();
  await copy.xlsx.readFile(path.join(dir, name + ".xlsx"));
  assert.equal(copy.getWorksheet("Product pairs").getCell("L4").value, 190);
  await home();
  await open(name + ".xlsx");
  await tab("Product pairs");
  await check(initial);
  await tab("Runs");
  await label("D2").fill("160");
  await label("D2").blur();
  await tab("Product pairs");
  await refresh();
  await check({ ...initial, B2: 190, D2: 190, J4: 320, L4: 250, M4: 190 });
  await home();
  console.log(
    "DAX SUMMARIZE and TREATAS paired filter, grouped measure, saved XLSX and source refresh passed",
  );
}
