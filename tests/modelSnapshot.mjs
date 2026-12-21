import assert from "node:assert/strict";
export async function verifySupplier(p) {
  const label = (name) => p.getByLabel(name, { exact: true });
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const metrics = p.locator(".sheetTabs").getByText("Metrics", { exact: true });
  await metrics.waitFor({ timeout: 100000 });
  await metrics.click();
  await click("Data");
  await click("Data model");
  assert.equal(await label("Model range").inputValue(), "A1:J6146");
  await p.getByText(/7 imported relationships/).waitFor();
  await label("Related table").selectOption("Vendor");
  assert.equal(await label("Many").inputValue(), "3");
  assert.equal(await label("One").inputValue(), "1");
  assert.equal(await label("Lookup range").inputValue(), "A1:B329");
  await label("Second lookup").selectOption("Defect Type");
  assert.equal(await label("Second many").inputValue(), "5");
  assert.equal(await label("Second one").inputValue(), "1");
  assert.equal(await label("Second range").inputValue(), "A1:C4");
  await label("Related table").selectOption("Defect Type");
  await label("DAX measures").fill(
    "Defects = SUM([Defect Qty])\nMinutes = SUM([Downtime min])",
  );
  await click("Add to preview");
  assert.match(
    await label("DAX measures").inputValue(),
    /_Count Metrics = COUNTROWS\('Metrics'\)/,
  );
  const grand = p
    .getByRole("dialog", { name: "Data model" })
    .locator("tr")
    .last();
  assert.deepEqual(await grand.locator("td").allTextContents(), [
    "Grand total",
    "56010955",
    "139288",
    "6145",
  ]);
  await click("Create report");
  await p.waitForFunction(
    () => document.querySelector('[aria-label="B5"]')?.value === "56010955",
  );
  console.log(
    "Power Pivot supplier model, 6145 records, seven relationships and three report totals passed",
  );
}
