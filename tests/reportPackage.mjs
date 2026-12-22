import JSZip from "jszip";
import Excel from "exceljs";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
export async function reportPackage(p, dir, native = false) {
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
  const measures = `Total = SUM(Sales[Amount])
Clients = CONCATENATEX(VALUES(Sales[Client]),Sales[Client]," & ",Sales[Client],ASC)
Low = COUNTROWS(FILTER(Sales, Sales[Amount] < 50))
Year to date = TOTALYTD([Total],Sales[Day])
December = CALCULATE([Total],DATESBETWEEN([Day],DATE(2023,12,1),DATE(2023,12,31)))
Other status = CALCULATE([Total],Sales[Status] = "B")
Visible B = CALCULATE(COUNTROWS(Sales),KEEPFILTERS([Status] = "B"))
Client list = CALCULATE([Total],Sales[Client] IN {"Zoë","Pat"})
Status B value = SUMX(Sales,LOOKUPVALUE(Sales[Amount],Sales[Client],Sales[Client],Sales[Status],"B",0))
Buyer team = LOOKUPVALUE(Teams[Team],Teams[Buyer],"Zoë","Unknown")
High order = IF(CONTAINS(Sales,Sales[Amount],31,Sales[Status],"A"),1,0)`;
  const modelReport = {
    source: "Sales",
    ref: "A1:D4",
    related: "Teams",
    relatedRef: "A1:B3",
    many: 0,
    one: 0,
    group: 1,
    filter: 2,
    match: '"a"',
    measures,
  };
  const sheet = (name, cells) => ({ name, cells, chart: "", styles: {} });
  const data = [
    {
      ...sheet("Summary", { A1: "Team", B1: "Total", A2: "West", B2: 65 }),
      modelReport,
    },
    sheet("Sales", {
      A1: "Client",
      B1: "Amount",
      C1: "Status",
      D1: "Day",
      D2: "2023-12-31",
      D3: "2024-01-01",
      D4: "2024-01-01",
      A2: "José",
      B2: 25,
      C2: "A",
      A3: "Zoë",
      B3: 40,
      C3: "A",
      A4: "Zoë",
      B4: 200,
      C4: "B",
    }),
    sheet("Teams", {
      A1: "Buyer",
      B1: "Team",
      A2: "José",
      B2: "West",
      A3: "Zoë",
      B3: "West",
    }),
    {
      ...sheet("All sales", { A1: "All", B2: 265 }),
      modelReport: {
        ...modelReport,
        filter: -1,
        split: 2,
        measures: "All = SUM([Amount])",
      },
    },
  ];
  fs.writeFileSync(
    path.join(dir, "Fixture.omega"),
    JSON.stringify({ name: "Fixture", type: 1, data }),
  );
  for (const [name, change, reason] of [
    [
      "Invalid",
      {
        modelReport: {
          ...data[3].modelReport,
          measures: "Bad = SUM([Missing])",
        },
      },
      /Missing/,
    ],
    ["Protected", { protect: { sheet: "1" } }, /Unprotect/],
  ]) {
    const sheets = [...data.slice(0, 3), { ...data[3], ...change }];
    fs.writeFileSync(
      path.join(dir, name + ".omega"),
      JSON.stringify({ name, type: 1, data: sheets }),
    );
    await open(name + ".omega");
    await p.locator(".sheetTabs").getByText("Summary").waitFor();
    await click("Data");
    await click("Edit data model");
    await label("DAX measures").fill("Changed = SUM([Amount])+1");
    if (name === "Invalid") p.once("dialog", (d) => d.accept());
    await click("Refresh all reports");
    await p.getByRole("alert").filter({ hasText: reason }).waitFor();
    await click("Cancel");
    assert.equal(await label("B2").inputValue(), "65");
    await home();
  }
  await open("Fixture.omega");
  await p.locator(".sheetTabs").getByText("Summary").waitFor();
  const plain = await save("XLSX", "PlainData");
  assert.ok(!plain.file("customXml/item1.xml"));
  const zip = await save("XLSX with Omega reports", "ModelData");
  const xml = await zip.file("customXml/item1.xml").async("string");
  assert.match(xml, /&amp;/);
  assert.match(xml, /&lt;/);
  assert.ok(!xml.includes("José"));
  assert.match(
    await zip.file("xl/_rels/workbook.xml.rels").async("string"),
    /Target="..\/customXml\/item1.xml"/,
  );
  assert.match(
    await zip.file("[Content_Types].xml").async("string"),
    /customXmlProperties/,
  );
  const wb = new Excel.Workbook();
  await wb.xlsx.readFile(path.join(dir, "ModelData.xlsx"));
  assert.equal(wb.getWorksheet("Summary").getCell("B2").value, 65);
  await home();
  await open("ModelData.xlsx");
  await p.locator(".sheetTabs").getByText("Sales", { exact: true }).click();
  await label("B2").fill("31");
  await label("B4").fill("225");
  await p.locator(".sheetTabs").getByText("Summary").click();
  await click("Data");
  await click("Edit data model");
  assert.equal(await label("DAX measures").inputValue(), measures);
  assert.equal(await label("Related table").inputValue(), "Teams");
  assert.equal(await label("Filter value").inputValue(), '"a"');
  p.once("dialog", (d) => d.accept());
  await click("Refresh report");
  await p.waitForFunction(
    () => document.querySelector('[aria-label="B2"]')?.value === "71",
  );
  assert.equal(await label("C2").inputValue(), "José & Zoë");
  assert.equal(await label("D2").inputValue(), "2");
  assert.equal(await label("E2").inputValue(), "40");
  assert.equal(await label("F2").inputValue(), "31");
  assert.equal(await label("G2").inputValue(), "225");
  assert.equal(await label("H2").inputValue(), "0");
  assert.equal(await label("I2").inputValue(), "40");
  assert.equal(await label("J2").inputValue(), "225");
  assert.equal(await label("K2").inputValue(), "West");
  assert.equal(await label("L2").inputValue(), "1");
  console.log(
    "DAX LOOKUPVALUE and CONTAINS refreshed after XLSX reopen and source edits",
  );
  console.log(
    "DAX direct filters, KEEPFILTERS and IN refreshed in linked XLSX report",
  );
  console.log(
    "DAX year boundary and December totals refreshed after XLSX reopen",
  );
  await click("Edit data model");
  p.once("dialog", (d) => d.dismiss());
  await click("Refresh all reports");
  await label("DAX measures").waitFor();
  p.once("dialog", (d) => d.accept());
  await click("Refresh all reports");
  await label("DAX measures").waitFor({ state: "detached" });
  await save("XLSX with Omega reports", "FilteredSales");
  const refreshed = new Excel.Workbook();
  await refreshed.xlsx.readFile(path.join(dir, "FilteredSales.xlsx"));
  const totals = refreshed.getWorksheet("All sales");
  assert.deepEqual(
    ["B2", "C2", "D2"].map((k) => totals.getCell(k).value),
    [71, 225, 296],
  );
  console.log(
    "Refresh all reports updated the filtered summary and unfiltered matrix together",
  );
  const summary = refreshed.getWorksheet("Summary");
  assert.deepEqual(
    ["B2", "G2", "H2", "I2", "J2", "K2", "L2"].map(
      (k) => summary.getCell(k).value,
    ),
    [71, 225, 0, 40, 225, "West", 1],
  );
  await p.locator(".sheetTabs").getByText("All sales").click();
  await click("Edit data model");
  assert.equal(await label("Report columns").inputValue(), "2");
  await click("Cancel");
  await home();
  zip.file(
    "customXml/item1.xml",
    xml.replace('"source":"Sales"', '"source":"Missing"'),
  );
  fs.writeFileSync(
    path.join(dir, "Missing.xlsx"),
    await zip.generateAsync({ type: "nodebuffer" }),
  );
  await open("Missing.xlsx");
  await p.locator(".sheetTabs").getByText("Summary").waitFor();
  assert.equal(await label("B2").inputValue(), "65");
  await click("Data");
  await p.getByText("Data model", { exact: true }).first().waitFor();
  assert.equal(
    await p.getByText("Edit data model", { exact: true }).count(),
    0,
  );
  await home();
  console.log(
    "XLSX report definitions, plain export, refresh and invalid source fallback passed",
  );
}
