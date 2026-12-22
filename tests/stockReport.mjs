import JSZip from "jszip";
import Excel from "exceljs";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
export async function stockReport(p, dir, native = false) {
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
  const measures = `On 14 Feb = SUM(Stock[Reams])
 Month open = OPENINGBALANCEMONTH([On 14 Feb],[Day])
 Month close = CLOSINGBALANCEMONTH([On 14 Feb],[Day])
 Net change = [Month close]-[Month open]
 Quarter open = OPENINGBALANCEQUARTER([On 14 Feb],[Day])
 Quarter close = CLOSINGBALANCEQUARTER([On 14 Feb],[Day])
 FY open = OPENINGBALANCEYEAR([On 14 Feb],[Day],,"3/31")
 FY close = CLOSINGBALANCEYEAR([On 14 Feb],[Day],,"3/31")`;
  const modelReport = {
    source: "Stock",
    related: "",
    relatedRef: "",
    many: 0,
    one: 0,
    ref: "A1:C14",
    group: 1,
    filter: 0,
    match: '"2024-02-14"',
    measures,
  };
  const data = [
    {
      name: "February 2024",
      cells: { A1: "Warehouse" },
      widths: [20, 16, 16, 16, 16, 17, 17, 16, 16],
      styles: {},
      chart: "",
      modelReport,
    },
    {
      name: "Stock",
      widths: [19, 21, 15],
      cells: {},
      styles: {},
      formats: {},
      chart: "",
    },
  ];
  const stock = data[1];
  const rows = [["Day", "Warehouse", "Reams"]];
  for (const [day, n, s] of [
    ["2023-03-31", 300, 150],
    ["2023-12-31", 340, 120],
    ["2024-01-31", 320, 140],
    ["2024-02-14", 280, 125],
    ["2024-02-29", 250, 160],
    ["2024-03-31", 260, 180],
  ])
    rows.push([day, "North", n], [day, "South", s]);
  rows.push(["2024-02-29", "North", 20]);
  rows.forEach((row, i) =>
    row.forEach((v, j) => {
      const k = "ABC"[j] + (i + 1);
      stock.cells[k] = v;
      if (!j) stock.formats[k] = "@";
      stock.styles[k] = !i
        ? { background: "#10725a", color: "#ffffff", fontWeight: "bold" }
        : {
            background: j === 2 ? "#e1f0fc" : i % 2 ? "#f3f8f7" : "#ffffff",
            color: j === 2 ? "#134d81" : "#1e3838",
          };
    }),
  );
  const name = "Paper inventory";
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
  await tab("February 2024");
  await refresh();
  await check({
    B2: 280,
    C2: 320,
    D2: 270,
    E2: -50,
    F2: 340,
    G2: 260,
    H2: 300,
    I2: 260,
    D4: 430,
    E4: -30,
  });
  const zip = await save("XLSX with Omega reports", name);
  assert.match(
    await zip.file("customXml/item1.xml").async("string"),
    /CLOSINGBALANCEYEAR/,
  );
  const wb = new Excel.Workbook();
  await wb.xlsx.readFile(path.join(dir, name + ".xlsx"));
  assert.equal(wb.getWorksheet("February 2024").getCell("D4").value, 430);
  await home();
  await open(name + ".xlsx");
  await tab("Stock");
  await label("C14").fill("45");
  await label("C14").blur();
  await tab("February 2024");
  await refresh();
  await check({ D2: 295, E2: -25, D3: 160, D4: 455, E4: -5, H4: 450, I4: 440 });
  await home();
  console.log(
    "DAX opening and closing balances, fiscal year, duplicate stock, XLSX report reopen and refresh passed",
  );
}
