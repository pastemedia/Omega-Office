import { preview } from "vite";
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const dir = fs.mkdtempSync("/tmp/exchange-");
console.log(dir);
const run = (...args) =>
  execFileSync("python", ["tests/interop.py", dir, ...args], {
    stdio: "inherit",
  });
run();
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
  await open("Exchange.docx");
  await p.locator(".page td").first().click();
  await click("Table tools");
  await click("Add row");
  await p.getByTitle("Find", { exact: true }).click();
  await p.getByPlaceholder("Find text").fill("review");
  await p.getByPlaceholder("Replace with").fill("updated");
  await click("Replace all");
  assert.match(await p.locator(".page").innerText(), /Quarterly updated/);
  await p.getByPlaceholder("Find text").fill("Appendix");
  await click("Next");
  await p.getByTitle("Link", { exact: true }).click();
  await p
    .getByPlaceholder("https://example.com")
    .fill("https://example.org/report");
  await click("Apply link");
  await p.locator(".page a").waitFor();
  await p.locator(".page").getByText("Items for updated").click();
  await p.getByTitle("Numbered list").click();
  await p.locator(".page ol").waitFor();
  await p.getByTitle("Find", { exact: true }).click();
  await p.getByLabel("Orientation").selectOption("Landscape");
  await shot("Writer");
  await save("docx");
  await p.getByTitle("Home").click();
  await open("Exchange.xlsx");
  await label("C2").fill("145");
  await label("A2").focus();
  await label("C2").focus();
  await click("Cell note");
  assert.equal(await label("Cell note text").inputValue(), "Original comment");
  await click("Done");
  await click("Format range");
  await label("Cell range").fill("C2:D2");
  await p.getByTitle("Italic range").click();
  await label("Range number format").selectOption("₹#,##0.00");
  await label("Cell range").fill("A5:C5");
  await click("Merge");
  await click("Unmerge");
  await click("Merge");
  await label("Cell range").fill("C2:D2");
  await click("Merge");
  await p.getByText("Move the other values before merging").waitFor();
  await p.locator(".toast").click();
  await shot("Sheets");
  await save("xlsx");
  run("verify");
} catch (e) {
  await shot("Failure");
  console.log((await p.locator("body").innerText()).slice(-450));
  throw e;
} finally {
  await browser.close();
}
