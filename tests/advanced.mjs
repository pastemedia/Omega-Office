import CFB from "cfb";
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
p.on("dialog", async (d) => d.accept());
try {
  await p.goto(server.resolvedUrls.local[0]);
  await p.getByText("Project Budget", { exact: true }).first().waitFor();
  execFileSync("python", [
    "-c",
    `
from docx import Document
from openpyxl import Workbook
w=Workbook()
w.active.append(["Client","City"])
w.active.append(["Meera","Mumbai"])
w.save("${dir}/Recipients.xlsx")
d=Document()
d.add_heading("Production agreement",1)
d.add_paragraph("Prepared for")
d.add_paragraph("Delivery is scheduled for Monday.")
d.add_paragraph("See")
d.save("${dir}/Proposal.docx")
`,
  ]);
  const page = p.locator(".page");
  const tool = (t) =>
    p.locator(".wordPanel").getByText(t, { exact: true }).first().click();
  const end = async (i) => {
    await page.locator("p").nth(i).click();
    await p.keyboard.press("End");
  };
  const download = async (t, n) => {
    const wait = p.waitForEvent("download", { timeout: 14000 });
    await tool(t);
    await (await wait).saveAs(path.join(dir, n));
  };
  await open("Proposal.docx");
  await page.locator("h1").click();
  await click("Word tools");
  await label("Bookmark name").fill("Contract");
  await tool("Add bookmark");
  await end(2);
  await p.keyboard.press("Space");
  await tool("Insert ref");
  await page.locator("[data-ref]").waitFor();
  await end(1);
  await label("Caption text").fill("Delivery schedule");
  await tool("Caption below paragraph");
  await page.locator("[data-caption]").waitFor();
  await shot("References");
  await tool("Pagination");
  await page.locator("h1").click();
  await p.locator(".flowRow").first().getByText("On").click();
  await label("Different first page").check();
  await p.getByPlaceholder("First page header").fill("Private draft");
  await label("Include page count").check();
  await tool("Mail merge");
  await label("Recipients").setInputFiles({
    name: "clients.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Client,City\nAnjali,Delhi\nRavi,Imphal"),
  });
  await end(0);
  await p.keyboard.press("Space");
  await p
    .locator(".mergeFields")
    .getByRole("button", { name: "Client", exact: true })
    .click();
  await p
    .locator(".letterPreview")
    .getByText(/Anjali/)
    .waitFor();
  await p.locator(".recipientFilter summary").click();
  await label("Recipient sort").selectOption("0");
  await p.locator(".recipientFilter input[type=checkbox]").first().check();
  await p.locator(".letterPreview").getByText(/Ravi/).waitFor();
  await label("Recipient filter field").selectOption("1");
  await label("Recipient filter value").fill("delhi");
  await p
    .locator(".letterPreview")
    .getByText(/Anjali/)
    .waitFor();
  await label("Include record 1").uncheck();
  await p.getByText(/No recipients selected/).waitFor();
  await click("Reset recipients");
  await shot("Letters");
  await download("Export 2 letters as ZIP", "Letters.zip");
  await label("Recipients").setInputFiles(path.join(dir, "Recipients.xlsx"));
  await p.locator(".letterPreview").getByText(/Meera/).waitFor();
  await download("Save this letter", "Letter.docx");
  await save("docx");
  await open("Edited.docx");
  await p.locator(".tabs").getByText("Edited", { exact: true }).waitFor();
  await page.locator("[data-merge]").waitFor();
  await page.locator("[data-ref]").waitFor();
  await page.locator("[data-caption]").waitFor();
  assert.equal(await page.locator("[data-bookmark=Contract]").count(), 1);
  await click("Word tools");
  await tool("Pagination");
  assert.equal(
    await p.getByPlaceholder("First page header").inputValue(),
    "Private draft",
  );
  assert.ok(await label("Include page count").isChecked());
  await tool("Revisions");
  await tool("Start tracking");
  await end(1);
  for (let i = 0; i < 7; i++) await p.keyboard.press("Backspace");
  await p.keyboard.type("Friday.");
  await download("Export tracked DOCX", "Review.docx");
  await open("Review.docx");
  await p.locator(".tabs").getByText("Review", { exact: true }).waitFor();
  await p.locator(".writerTools").getByText("Review", { exact: true }).click();
  await p.locator(".revision ins").waitFor();
  assert.match(await page.innerText(), /Friday/);
  await shot("Revisions");
  await click("Reject all");
  assert.match(await page.innerText(), /Monday/);
  execFileSync("python", ["tests/advanced.py", dir], { stdio: "inherit" });
  console.log("Advanced Writer checks passed");
} catch (e) {
  await shot("Failure");
  console.log((await p.locator("body").innerText()).slice(-510));
  throw e;
} finally {
  await browser.close();
}
