import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import Excel from "exceljs";
import { setTimeout as delay } from "node:timers/promises";
export async function templateGallery(p, dir, native) {
  const side = (t) =>
    p.locator(".sidebar").getByText(t, { exact: true }).click();
  const home = () => p.getByTitle("Home", { exact: true }).click();
  const gallery = () => side("Templates");
  const filter = (t) =>
    p
      .locator(".templateFilters")
      .getByRole("button", { name: t, exact: true })
      .click();
  const label = (t) => p.getByLabel(t, { exact: true });
  const card = (name) =>
    p
      .locator(".card")
      .filter({ has: p.locator(".meta b", { hasText: name }) })
      .first();
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const check = async (n) => {
    await label("D12").waitFor();
    assert.equal(
      Number((await label("D12").inputValue()).replaceAll(",", "")),
      n,
    );
  };
  const edit = async (n) => {
    await label("B2").fill(String(n));
    await label("A1").focus();
  };
  async function xlsx(name) {
    const file = path.join(dir, name + ".xlsx");
    const dl = native ? null : p.waitForEvent("download");
    await click("Export");
    await click("XLSX");
    if (dl) await (await dl).saveAs(file);
    for (let i = 0; i < 100 && !fs.existsSync(file); i++) await delay(100);
    const wb = new Excel.Workbook();
    await wb.xlsx.readFile(file);
    return wb.worksheets[0];
  }
  await gallery();
  await filter("Sheets");
  assert.equal(await p.locator(".card").count(), 6);
  await p.screenshot({ path: path.join(dir, "templates.png") });
  await p.getByPlaceholder("Search templates").fill("invo");
  assert.equal(await p.locator(".card").count(), 1);
  await card("Invoice").click();
  await check(11330);
  await edit(300);
  await check(12930);
  await click("Export");
  await click("Save as template");
  await label("Template name").fill("Press estimate");
  await click("Save template");
  await p.locator(".templateDialog").waitFor({ state: "detached" });
  if (!native) {
    await home();
    await p.reload();
    await gallery();
    await filter("Personal");
    await card("Press estimate").click();
    await check(12930);
  }
  await edit(400);
  await home();
  await gallery();
  await filter("Personal");
  await card("Press estimate").click();
  await check(12930);
  assert.equal((await xlsx("Press estimate")).getCell("D12").result, 12930);
  await click("Export");
  await click("Save as template");
  assert.ok(await p.locator(".templateDialog .primary").isDisabled());
  await p.keyboard.press("Escape");
  await edit(350);
  await home();
  await gallery();
  await filter("Personal");
  await card("Press estimate").click();
  await check(12930);
  await home();
  await gallery();
  await filter("Personal");
  await card("Press estimate").hover();
  if (native)
    await p.evaluate(() => {
      const previous = window.confirm;
      window.confirm = () => {
        window.confirm = previous;
        return true;
      };
    });
  else p.once("dialog", (d) => d.accept());
  await p.getByTitle("Delete template").click();
  await card("Press estimate").waitFor({ state: "detached" });
  await filter("Sheets");
  await card("Invoice").click();
  await check(11330);
  await home();
  await gallery();
  await card("Cash flow forecast").click();
  assert.ok((await xlsx("Cash flow forecast")).getColumn(1).width > 10);
  await home();
  await gallery();
  await filter("Writer");
  await card("Report").click();
  await p
    .locator(".page")
    .filter({ hasText: "Delivery performance" })
    .first()
    .waitFor();
  await home();
  await gallery();
  await filter("Slides");
  await card("Education").click();
  await label("Speaker notes").waitFor();
  assert.ok(await label("Speaker notes").inputValue());
  assert.equal(await p.locator(".prStudio .rail button").count(), 4);
  await home();
  await gallery();
  await filter("Video");
  assert.match(await card("Travel").innerText(), /5 scenes/);
  await card("Travel").click();
  assert.equal(await label("Seconds").inputValue(), "4");
  await home();
  await side("Home");
  console.log(
    "Template gallery, independent copies, deletion, calculated XLSX and four editors passed",
  );
}
