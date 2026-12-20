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
p.setDefaultTimeout(18000);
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
  const versions = async (title) => {
    await click("Versions");
    await label("Version name").fill(title);
    await click("Save version");
    await p
      .locator(".versionsBody aside .chosen")
      .filter({ hasText: title })
      .waitFor();
    await p.locator(".versionDiff").waitFor();
    await p.getByTitle("Close history").click();
  };
  await click("Field Notes");
  await versions("Original draft");
  await p.locator(".page p").last().click();
  await p.keyboard.press("Control+End");
  await p.keyboard.type(" The sun was rising.");
  await click("Word tools");
  await click("Accessibility");
  await label("Picture description").fill(
    "Green hills fading into mist at dawn",
  );
  await shot("Accessibility");
  await click("Save description");
  await p.getByText("No issues detected").waitFor();
  await save("docx");
  execFileSync("python", [
    "-c",
    `
import zipfile
from openpyxl import Workbook
with zipfile.ZipFile("${dir}/Edited.docx") as f:
 assert b'descr="Green hills fading into mist at dawn"' in f.read('word/document.xml')
w=Workbook()
w.active.title="Summary"
w.active['A1']='Products'
w.active['B2']='Matches'
w.active['B3']='GARDEN sale'
w.active['B4']='=UPPER("garden")'
w.active['B5']=123
s=w.create_sheet("Orders")
s["F458"]="Garden furniture"
s["F459"]="Garden tools"
s["F460"]="=SUM(B2:B9)"
w.save("${dir}/Find.xlsx")
`,
  ]);
  await p.reload();
  await click("Field Notes");
  await click("Versions");
  await p.locator(".versionDiff ins").first().waitFor();
  assert.match(await p.locator(".versionDiff").innerText(), /sun was rising/);
  await shot("Versions");
  await click("Open as copy");
  await p
    .locator(".tabs")
    .getByText("Field Notes — Original draft", { exact: true })
    .waitFor();
  assert.doesNotMatch(await p.locator(".page").innerText(), /sun was rising/);
  await open("Edited.docx");
  await p.locator(".tabs").getByText("Edited", { exact: true }).waitFor();
  assert.equal(
    await p.locator(".page img").first().getAttribute("alt"),
    "Green hills fading into mist at dawn",
  );
  await open("Find.xlsx");
  await p.locator(".sheetTabs").getByText("Summary").waitFor();
  await versions("Before edits");
  await p.keyboard.press("Control+f");
  await p.getByPlaceholder("Search workbook").fill("garden");
  await p.locator(".foundCells button").filter({ hasText: "F459" }).waitFor();
  await shot("FindCells");
  await p.locator(".foundCells button").filter({ hasText: "F459" }).click();
  await label("F459").waitFor();
  assert.equal(await label("F459").inputValue(), "Garden tools");
  await label("F459").fill("Garden seats");
  await p.getByTitle("Bold", { exact: true }).click();
  await p.keyboard.press("Control+h");
  await p.getByPlaceholder("Search workbook").fill("garden");
  await label("Replacement text").fill("=100");
  await p.getByText(/3 skipped/).waitFor();
  await label("Replacement text").fill("Patio");
  await p.getByText(/3 selected/).waitFor();
  await p
    .locator(".replaceHit")
    .filter({ hasText: "F459" })
    .locator("input")
    .uncheck();
  await shot("Replace");
  await click("Replace selected");
  assert.equal(await label("F458").inputValue(), "Patio furniture");
  assert.equal(await label("F459").inputValue(), "Garden seats");
  await click("Versions");
  await p
    .locator(".versionDiff")
    .getByText(/Patio sale/)
    .waitFor();
  assert.match(await p.locator(".versionDiff").innerText(), /style changed/);
  await p
    .locator(".versionDiff")
    .getByText(/Garden seats/)
    .waitFor();
  await p.getByTitle("Delete version").click();
  await p
    .locator(".versionsBody aside")
    .getByText("Before edits")
    .waitFor({ state: "detached" });
  await p.getByTitle("Close history").click();
  await p.keyboard.press("Control+f");
  await label("Look in").selectOption("Formulas");
  await p.getByPlaceholder("Search workbook").fill("SUM(");
  await p.locator(".foundCells button").first().click();
  await label("F460").waitFor();
  for (const [name, title] of [
    ["Studio Portfolio", "Design signoff"],
    ["Golden Hour", "Before soundtrack"],
  ]) {
    await p.getByTitle("Home").click();
    await click(name);
    await versions(title);
    if (name === "Studio Portfolio")
      await label("Speaker notes").fill("Opening remarks");
    else await label("Seconds").fill("7");
    await click("Versions");
    await p
      .locator(".versionDiff")
      .getByText(name === "Studio Portfolio" ? /speaker notes/ : /duration/)
      .waitFor();
    await p.getByTitle("Close history").click();
  }
  console.log(
    "Named versions, comparisons, cross-sheet search and accessible DOCX passed",
  );
} catch (e) {
  await shot("Failure");
  console.log((await p.locator("body").innerText()).slice(-390));
  throw e;
} finally {
  await browser.close();
}
