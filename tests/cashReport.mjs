import JSZip from "jszip";
import Excel from "exceljs";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
export async function cashReport(p, dir, native = false) {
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
  const measures = `Net receipts = SUM([Amount])
 Return pct = ROUND(100*XIRR(Flows,[Amount],[Day],0.1,BLANK()),2)
 NPV at 10 pct = ROUND(XNPV(Flows,[Amount],[Day],0.1),2)
 Transactions = COUNTROWS(Flows)`;
  const modelReport = {
    source: "Flows",
    related: "",
    relatedRef: "",
    many: 0,
    one: 0,
    ref: "A1:C7",
    group: 1,

    measures,
  };
  const data = [
    {
      name: "Investment review",
      cells: { A1: "Project" },
      widths: [24, 20, 19, 21, 20],
      styles: {},
      chart: "",
      modelReport,
    },
    {
      name: "Flows",
      widths: [19, 21, 15],
      cells: {},
      styles: {},
      formats: {},
      chart: "",
    },
  ];
  const flows = data[1];
  const rows = [
    ["Day", "Project", "Amount"],
    ["2025-01-01", "Press", -10000],
    ["2025-01-01", "Binder", -5000],
    ["2026-01-01", "Press", 5500],
    ["2026-01-01", "Binder", 2500],
    ["2027-01-01", "Press", 6050],
    ["2027-01-01", "Binder", 4200],
  ];
  rows.forEach((row, i) =>
    row.forEach((v, j) => {
      const k = "ABC"[j] + (i + 1);
      flows.cells[k] = v;
      if (!j) flows.formats[k] = "@";
      flows.styles[k] = !i
        ? { background: "#10725a", color: "#ffffff", fontWeight: "bold" }
        : {
            background: j === 2 ? "#e1f0fc" : i % 2 ? "#f3f8f7" : "#ffffff",
            color: j === 2 ? "#134d81" : "#1e3838",
          };
    }),
  );
  const name = "Equipment returns";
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
  await tab("Investment review");
  await refresh();
  await check({
    A2: "Press",
    B2: 1550,
    C2: 10,
    D2: 0,
    E2: 3,
    A3: "Binder",
    B3: 1700,
    C3: 20,
    D3: 743.8,
    E4: 6,
  });
  const zip = await save("XLSX with Omega reports", name);
  assert.match(await zip.file("customXml/item1.xml").async("string"), /XIRR/);
  const wb = new Excel.Workbook();
  await wb.xlsx.readFile(path.join(dir, name + ".xlsx"));
  assert.equal(wb.getWorksheet("Investment review").getCell("C3").value, 20);
  await home();
  await open(name + ".xlsx");
  await tab("Flows");
  await label("C7").fill("3300");
  await label("C7").blur();
  await tab("Investment review");
  await refresh();
  await check({ C2: 10, C3: 10, B3: 800, D3: 0, C4: 10, E4: 6 });
  await home();
  console.log(
    "DAX XIRR and XNPV project returns, XLSX reopen and combined cash flow refresh passed",
  );
}
