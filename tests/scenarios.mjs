import { strict as assert } from "node:assert";
import path from "node:path";
import fs from "node:fs";
import { PDFDocument } from "pdf-lib";
import Excel from "exceljs";
import { Document, Packer, Paragraph } from "docx";
export async function scenarios(p, dir, native = false) {
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const label = (t) => p.getByLabel(t, { exact: true });
  const load = async (name) =>
    p.locator("main>input").setInputFiles(path.join(dir, name));
  const shot = (name) => p.screenshot({ path: path.join(dir, name + ".png") });
  const home = () => p.getByTitle("Home", { exact: true }).click();
  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph("Introduction"),
          new Paragraph("Landscape content"),
        ],
      },
    ],
  });
  fs.writeFileSync(path.join(dir, "Pages.docx"), await Packer.toBuffer(doc));
  await load("Pages.docx");
  await p.locator(".page p").first().click();
  await click("Word tools");
  await click("Sections");
  await label("Landscape").check();
  await click("Insert section break");
  await p.locator(".page hr[data-section]").waitFor();
  const bytes = native
    ? new Uint8Array(
        await p.evaluate(async () =>
          Array.from(await window.office.printBytes()),
        ),
      )
    : await p.pdf({ preferCSSPageSize: true, printBackground: true });
  fs.writeFileSync(path.join(dir, "Sections.pdf"), bytes);
  const pages = (await PDFDocument.load(bytes)).getPages();
  assert.equal(pages.length, 2);
  assert.ok(pages[0].getWidth() < pages[0].getHeight());
  assert.ok(pages[1].getWidth() > pages[1].getHeight());
  await home();
  const book = new Excel.Workbook();
  const sales = book.addWorksheet("Sales"),
    regions = book.addWorksheet("Customers");
  sales.addRows([
    ["Customer", "Budget", "Spent"],
    ["A", 100, 50],
    ["B", 200, 125],
    ["A", 200, 100],
    ["C", 300, 225],
    ["A", 500, 300],
  ]);
  regions.addRows([
    ["ID", "Area"],
    ["A", "West"],
    ["B", "East"],
    ["C", "East"],
  ]);
  const formulas = {
    E2: "PERCENTILE.INC(B2:B6,0.5)",
    E3: "RANK.AVG(200,B2:B6)",
    E4: "MODE.SNGL(B2:B6)",
    E5: 'NUMBERVALUE("1.000,25",",",".")',
    F2: "TOCOL(B2:C3)",
    G2: "TOROW(B2:C3)",
    G4: "FORECAST.LINEAR(4,B2:B3,K2:K3)",
    G5: "QUARTILE.EXC(B2:B6,2)",
    G6: "XIRR(L2:L3,M2:M3)",
  };
  sales.getCell("K2").value = 1;
  sales.getCell("K3").value = 2;
  sales.getCell("L2").value = -100;
  sales.getCell("L3").value = 110;
  sales.getCell("M2").value = 44000;
  sales.getCell("M3").value = 44365;
  for (const [k, formula] of Object.entries(formulas))
    sales.getCell(k).value = { formula, result: 0 };
  await book.xlsx.writeFile(path.join(dir, "Metrics.xlsx"));
  await load("Metrics.xlsx");
  await p.locator(".sheetTabs").getByText("Sales").waitFor();
  for (const [k, v] of Object.entries({
    E2: 200,
    E3: 3.5,
    E4: 200,
    E5: 1000.25,
    F5: 125,
    H2: 50,
    G4: 400,
    G5: 200,
    G6: 0.1,
  })) {
    const actual = await label(k).inputValue();
    assert.ok(
      Math.abs(Number(actual) - v) < 1e-7,
      k + " got " + actual + " expected " + v,
    );
  }
  await click("Formulas");
  await click("VBA worksheet macros");
  const editor = label("VBA source"),
    example = await editor.inputValue();
  await editor.fill('Range("D1").Value = "Changed"\nUnsupportedAction');
  await click("Preview macro");
  await p.getByText(/Unsupported statement/).waitFor();
  assert.equal(await label("D1").inputValue(), "");
  await editor.fill(example);
  await click("Preview macro");
  await p.getByText("7 cells targeted").waitFor();
  await shot("Macro");
  await click("Apply macro");
  assert.equal(await label("D7").inputValue(), "500");
  await click("Data");
  await label("Range").fill("A1:D6");
  await click("Data model");
  await label("Related table").selectOption("Customers");
  await label("Lookup range").fill("A1:B4");
  await label("Group by").selectOption("1");
  await label("DAX measures").fill(
    "Revenue = SUM(Sales[Budget])\nBuyers = DISTINCTCOUNT(Sales[Customer])\nAverage per customer = DIVIDE([Revenue], [Buyers], 0)",
  );
  await p.getByText("Grand total", { exact: true }).waitFor();
  await shot("Measures");
  await click("Create report");
  await p.locator(".sheetTabs").getByText("Model 1").waitFor();
  for (const [k, v] of Object.entries({
    A2: "West",
    B2: "800",
    C2: "1",
    D3: "250",
    B4: "1300",
    D4: "433.3333333333333",
  })) {
    const actual = await label(k).inputValue();
    assert.ok(
      actual === v || Math.abs(Number(actual) - Number(v)) < 1e-6,
      k + " got " + actual,
    );
  }
  await p.locator(".sheetTabs").getByText("Sales").click();
  await label("B2").fill("200");
  await p.locator(".sheetTabs").getByText("Model 1").click();
  if (!(await p.locator(".desk").count())) await click("Data");
  await click("Edit data model");
  p.once("dialog", (d) => d.accept());
  await click("Refresh report");
  await p.waitForFunction(
    () => document.querySelector('[aria-label="B4"]')?.value === "1400",
  );
  console.log(
    "Section PDF, formula calculations, macro isolation, DAX measures, relationship and report refresh passed",
  );
}
