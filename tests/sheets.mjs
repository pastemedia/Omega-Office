import { preview } from "vite";
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const dir = fs.mkdtempSync("/tmp/exchange-");
console.log(dir);
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
});
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
server.httpServer.unref();
const p = await browser.newPage({ viewport: { width: 1440, height: 920 } });
p.setDefaultTimeout(6000);
p.on("pageerror", console.log);
const click = (t) => p.getByText(t, { exact: true }).first().click();
const label = (t) => p.getByLabel(t, { exact: true });
const shot = (k) => p.screenshot({ path: path.join(dir, k + ".png") });
const open = (name) =>
  p.locator("main>input").setInputFiles(path.join(dir, name));
async function save(ext) {
  await click("Export");
  const result = p.waitForEvent("download");
  await click(ext.toUpperCase());
  await (await result).saveAs(path.join(dir, "Edited." + ext));
}
try {
  await p.goto(server.resolvedUrls.local[0]);
  await p.getByText("Project Budget", { exact: true }).first().waitFor();
  const X = await import("@e965/xlsx");
  const wb = X.utils.book_new();
  X.utils.book_append_sheet(
    wb,
    X.utils.aoa_to_sheet([
      ["Product", "Units", "Sales"],
      ["Books", 2, 2400],
      ["Cards", 4, 3300],
      ["Posters", 5, 4240],
    ]),
    "Sales",
  );
  X.set_fs(fs);
  X.writeFile(wb, path.join(dir, "Sample.xls"));
  await open("Sample.xls");
  await label("B2").waitFor();
  await click("Dismiss");
  const val = async (k, v) => {
    await label("A1").focus();
    assert.equal(await label(k).inputValue(), String(v), k);
  };
  await val("B2", 2);
  await label("D2").fill("=SEQUENCE(3)");
  await val("D4", 3);
  await label("E2").fill("=B2*2");
  await click("Cells");
  const range = (r) => label("Range").fill(r);
  await range("E2");
  await label("Extend to").fill("E4");
  await click("Apply fill");
  await val("E4", 10);
  await range("A1:C4");
  await click("Format as Excel table");
  await click("All borders");
  await click("Formulas");
  await range("B2:B4");
  await label("Range name").fill("UnitsSold");
  await click("Define name");
  await label("F2").fill("=SUM(UnitsSold)");
  await val("F2", 11);
  await label("B2").fill("7");
  await val("F2", 16);
  await click("Print");
  await range("A1:F4");
  await click("Set print area");
  await label("Header").fill("Sales report");
  await click("Print preview");
  await p.locator(".paperScroll").waitFor();
  await click("Close preview");
  await p.pdf({ path: path.join(dir, "Sales.pdf"), preferCSSPageSize: true });
  const pdf = execFileSync("pdftotext", [path.join(dir, "Sales.pdf"), "-"], {
    encoding: "utf8",
  });
  assert.match(pdf, /Sales report/);
  assert.match(pdf, /Books/);
  assert.doesNotMatch(pdf, /Set print area/);
  await save("ods");
  await click("Charts");
  await range("A1:C4");
  await label("Title").fill("Units and sales");
  await click("Combo");
  await click("Add chart");
  await p.locator(".graphic canvas").first().waitFor({ timeout: 12000 });
  await p.waitForTimeout(800);
  await shot("Studio");
  await p.getByTitle("Remove chart").click();
  await click("Business");
  await shot("Business");
  for (const n of await p.locator(".plans button").allTextContents()) {
    await p.locator(".plans").getByText(n, { exact: true }).click();
    await p
      .locator(".sheetTabs .chosen")
      .getByText(n, { exact: true })
      .or(p.locator(".sheetTabs .chosen").filter({ hasText: n }))
      .first()
      .waitFor();
    await click("Business");
  }
  await click("Business");
  await save("xlsx");
  await open("Edited.xlsx");
  await p.locator(".sheetTabs .chosen").filter({ hasText: "Sales" }).waitFor();
  await val("F2", 16);
  await val("D4", 3);
  execFileSync("python", ["tests/sheets.py", dir], { stdio: "inherit" });
  await open("Edited.ods");
  await p.getByText(/Converted ODS/).waitFor();
  await val("B2", 7);
  console.log("Sheets checks passed");
} catch (e) {
  await shot("Failure");
  console.log((await p.locator("body").innerText()).slice(-380));
  throw e;
} finally {
  await browser.close();
}
