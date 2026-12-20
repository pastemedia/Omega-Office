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
p.setDefaultTimeout(20000);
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
  p.setDefaultTimeout(20000);
  const home = () => p.getByTitle("Home", { exact: true }).click();
  await click("Field Notes");
  const para = p.locator(".page p").last();
  await para.click();
  await p.keyboard.press("Control+End");
  await p.keyboard.type(" They is ready.");
  await click("Word tools");
  await click("Grammar");
  await click("Apply fix");
  assert.match(await para.innerText(), /They are ready/);
  await para.click();
  await p.keyboard.press("Control+End");
  await click("Equations");
  await click("Insert equation");
  await p.locator(".page [data-equation]").waitFor();
  await shot("Equations");
  await p.locator(".page h1").click();
  await click("Sections");
  await label("Landscape").check();
  await click("Insert section break");
  await p.locator(".page hr[data-section]").waitFor();
  await save("docx");
  execFileSync("python", [
    "-c",
    `
from docx import Document
from zipfile import ZipFile
p="${dir}/Edited.docx"
d=Document(p)
assert len(d.sections)==2
assert d.sections[1].page_width>d.sections[1].page_height
assert b'<m:f>' in ZipFile(p).read("word/document.xml")
`,
  ]);
  await open("Edited.docx");
  await p.locator(".tabs").getByText("Edited", { exact: true }).waitFor();
  await p.locator(".page [data-equation]").waitFor();
  await p.locator(".page hr[data-section]").waitFor();
  await home();
  await click("Project Budget");
  await click("Data");
  await label("Range").fill("A1:C6");
  await click("Transform data");
  await label("Operation").selectOption("Uppercase");
  await click("Add step");
  await label("Transform column").selectOption("1");
  await label("Operation").selectOption("Sort descending");
  await click("Add step");
  await shot("Query");
  await click("Load to new sheet");
  await p
    .locator(".sheetTabs .chosen")
    .getByText("Query 1")
    .or(p.locator(".sheetTabs .chosen").filter({ hasText: "Query 1" }))
    .first()
    .waitFor();
  assert.equal(await label("A2").inputValue(), "MARKETING");
  await click("Budget");
  await label("B2").fill("7000");
  await click("Query 1");
  if (!(await p.locator(".desk").count())) await click("Data");
  await click("Edit & refresh query");
  await click("Refresh output");
  assert.equal(await label("A2").inputValue(), "DESIGN");
  await click("Pivot table");
  await p.getByLabel("Calculate").selectOption("Median");
  await click("Create pivot");
  await click("Slicers");
  await p.locator(".slice10").getByText("DESIGN").click();
  await p.locator(".slice10").getByText("TRAVEL").click();
  await shot("Slicers");
  await click("Apply slicers");
  assert.equal(await label("B4").inputValue(), "4750");
  await home();
  await click("Studio Portfolio");
  await click("Diagram");
  await click("Hierarchy");
  await shot("Diagram");
  await click("Insert diagram");
  await click("Present");
  await p.locator(".present").waitFor();
  const count = () => p.locator(".present .item:visible").count();
  const before = await count();
  await p.keyboard.press("ArrowRight");
  await p.waitForTimeout(250);
  assert.equal(await count(), before + 2);
  await p.keyboard.press("Escape");
  await save("pptx");
  execFileSync("python", [
    "-c",
    `
from pptx import Presentation
p=Presentation("${dir}/Edited.pptx")
assert any(s.has_text_frame and s.text=='Design' for s in p.slides[1].shapes)
`,
  ]);
  await home();
  await click("Golden Hour");
  await p.getByLabel("Transition", { exact: true }).selectOption("Iris");
  await label("Blend seconds").fill("1.2");
  await click("Show midpoint");
  await p.waitForTimeout(450);
  await shot("Iris");
  await click("Colour & keyframes");
  await click("Add keyframe");
  await p.getByLabel("Incoming curve").first().selectOption("Ease out");
  await label("Keyframe position").fill("0.4");
  assert.equal(await label("Keyframe position").inputValue(), "0.4");
  console.log("All eight studio tool checks passed");
} catch (e) {
  await shot("Failure");
  console.log((await p.locator("body").innerText()).slice(-410));
  throw e;
} finally {
  await browser.close();
}
