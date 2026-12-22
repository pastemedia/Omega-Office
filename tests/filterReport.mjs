import JSZip from "jszip";
import Excel from "exceljs";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
export async function filterReport(p, dir, native = false) {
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
 Product = CALCULATE([Net],ALLEXCEPT(Orders,[Product]))
 Selection = CALCULATE([Net],ALLSELECTED())
 All orders = CALCULATE([Net],REMOVEFILTERS())`;
  const modelReport = {
    source: "Orders",
    related: "",
    relatedRef: "",
    many: 0,
    one: 0,
    ref: "A1:D7",
    group: 0,
    split: 1,
    filter: 2,
    match: '"paid"',

    measures,
  };
  const data = [
    {
      name: "Sales review",
      cells: { A1: "Project" },
      widths: [16, ...Array(12).fill(22)],
      styles: {},
      chart: "",
      modelReport,
    },
    {
      name: "Orders",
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
    ["Cards", "East", "Paid", 100],
    ["Cards", "West", "Paid", 200],
    ["Books", "East", "Paid", 50],
    ["Books", "West", "Paid", 150],
    ["Cards", "East", "Open", 25],
    ["Books", "West", "Open", 75],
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
  const name = "Sales context";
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
  await tab("Sales review");
  await refresh();
  await check({
    A2: "Cards",
    B2: 100,
    C2: 325,
    D2: 500,
    E2: 600,
    F2: 200,
    G2: 325,
    J2: 300,
    K2: 325,
    J3: 200,
    K3: 275,
    J4: 500,
    L4: 500,
    M4: 600,
  });
  const zip = await save("XLSX with Omega reports", name);
  assert.match(
    await zip.file("customXml/item1.xml").async("string"),
    /ALLEXCEPT/,
  );
  const copy = new Excel.Workbook();
  await copy.xlsx.readFile(path.join(dir, name + ".xlsx"));
  assert.equal(copy.getWorksheet("Sales review").getCell("K3").value, 275);
  await home();
  await open(name + ".xlsx");
  await tab("Orders");
  await label("C6").fill("Paid");
  await label("C6").blur();
  await tab("Sales review");
  await refresh();
  await check({
    B2: 125,
    C2: 325,
    D2: 525,
    E2: 600,
    F2: 200,
    J2: 325,
    K3: 275,
    J4: 525,
    L4: 525,
    M4: 600,
  });
  await home();
  console.log(
    "DAX product, selection and grand totals, XLSX definitions and changed order refresh passed",
  );
}
