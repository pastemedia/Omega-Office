import JSZip from "jszip";
import path from "node:path";
import fs from "node:fs";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
export async function catalogReport(p, dir, native) {
  const label = (t) => p.getByLabel(t, { exact: true });
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const tab = (t) =>
    p.locator(".sheetTabs").getByText(t, { exact: true }).click();
  const home = () => p.getByTitle("Home", { exact: true }).click();
  const open = (name) =>
    p.locator("main>input").setInputFiles(path.join(dir, name));
  const save = async (name, format = "XLSX with Omega reports") => {
    const out = path.join(dir, name + ".xlsx");
    await label("Project name").fill(name);
    await click("Export");
    const dl = native ? null : p.waitForEvent("download");
    await click(format);
    if (dl) await (await dl).saveAs(out);
    for (let i = 0; i < 150 && !fs.existsSync(out); i++) await delay(100);
    return JSZip.loadAsync(fs.readFileSync(out));
  };
  const link = {
    many: 0,
    one: 0,
    group: 1,
    related: "Calendar",
    relatedRef: "A1:B3",
  };
  const orders = {
    name: "Orders",
    chart: "",
    widths: [20, 20, 20],
    styles: {},
    cells: {
      A1: "Order date",
      B1: "Ship date",
      C1: "Amount",
      A2: 1,
      B2: 2,
      C2: 100,
      A3: 1,
      B3: 1,
      C3: 40,
      A4: 2,
      B4: 2,
      C4: 60,
    },
    importedLinks: {
      ...link,
      ref: "A1:C4",
      measures: "Rows = COUNTROWS('Orders')",
    },
    modelCatalog: {
      links: [link, { ...link, many: 1, inactive: true }],
      measures: [
        {
          name: "Net",
          formula: "[Gross] - [Fees]",
          inferred: false,
          unused: "OMIT THIS FIELD",
        },
        { name: "Gross", formula: "SUM(Orders[Amount])", inferred: false },
        { name: "Fees", formula: "[Gross] * 0.1", inferred: false },
      ],
    },
  };
  const calendar = {
    name: "Calendar",
    chart: "",
    widths: [20, 20],
    styles: {},
    cells: { A1: "Key", B1: "Month", A2: 1, B2: "March", A3: 2, B3: "April" },
  };
  fs.writeFileSync(
    path.join(dir, "Catalog.omega"),
    JSON.stringify({ name: "Catalog", type: 1, data: [orders, calendar] }),
  );
  await open("Catalog.omega");
  await tab("Orders");
  const plain = await save("Plain snapshot", "XLSX");
  assert.equal(plain.file("customXml/item1.xml"), null);
  const zip = await save("Order snapshot");
  const xml = await zip.file("customXml/item1.xml").async("string");
  assert.match(xml, /"kind":"catalog"/);
  assert.doesNotMatch(xml, /OMIT THIS FIELD/);
  await home();
  await open("Order snapshot.xlsx");
  await tab("Orders");
  const dialog = p.getByRole("dialog", { name: "Data model" });
  const preview = () =>
    dialog
      .locator("tr")
      .evaluateAll((rows) =>
        rows
          .map((row) =>
            Array.from(row.querySelectorAll("td"), (cell) => cell.textContent),
          )
          .filter((r) => r.length),
      );
  await click("Data");
  await click("Data model");
  assert.equal(await label("Model range").inputValue(), "A1:C4");
  assert.equal(await label("Imported relationship").inputValue(), "0");
  await label("DAX measures").fill("");
  await click("Add to preview");
  assert.equal(
    await label("DAX measures").inputValue(),
    "Gross = SUM(Orders[Amount])\nFees = [Gross] * 0.1\nNet = [Gross] - [Fees]",
  );
  assert.deepEqual(await preview(), [
    ["Month", "Gross", "Fees", "Net"],
    ["March", "140", "14", "126"],
    ["April", "60", "6", "54"],
    ["Grand total", "200", "20", "180"],
  ]);
  await label("Imported relationship").selectOption("1");
  assert.equal(await label("Many").inputValue(), "1");
  assert.deepEqual(await preview(), [
    ["Month", "Gross", "Fees", "Net"],
    ["April", "160", "16", "144"],
    ["March", "40", "4", "36"],
    ["Grand total", "200", "20", "180"],
  ]);
  await click("Create report");
  await tab("Model 1");
  await save("Shipped orders");
  await home();
  await open("Shipped orders.xlsx");
  await tab("Model 1");
  await click("Data");
  await click("Edit data model");
  assert.equal(await label("Imported relationship").inputValue(), "1");
  await dialog.getByText("Cancel", { exact: true }).click();
  await tab("Orders");
  await click("Data");
  await click("Data model");
  assert.equal(await label("Imported relationship").inputValue(), "0");
  await dialog.getByText("Cancel", { exact: true }).click();
  await home();
  zip.file("customXml/item1.xml", xml.replace('"many":0', '"many":999'));
  fs.writeFileSync(
    path.join(dir, "Broken catalog.xlsx"),
    await zip.generateAsync({ type: "nodebuffer" }),
  );
  await open("Broken catalog.xlsx");
  await p
    .getByText(/Some custom workbook data could not be restored/)
    .first()
    .waitFor();
  assert.equal(await label("C2").inputValue(), "100");
  await click("Dismiss");
  await home();
  console.log(
    "Power Pivot snapshot catalog, dependent measures, inactive shipping key, independent report defaults and damaged catalog recovery passed",
  );
}
