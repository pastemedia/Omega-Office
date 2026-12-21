import CFB from "cfb";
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
p.on("dialog", async (d) => d.accept());
try {
  await p.goto(server.resolvedUrls.local[0]);
  await p.getByText("Project Budget", { exact: true }).first().waitFor();
  // Small Word binary fixture with a Unicode piece and a separate table stream.
  const legacy = CFB.utils.cfb_new(),
    stream = Buffer.alloc(4096),
    table = Buffer.alloc(512);
  const sample = "Legacy paragraph বাংলা";
  stream.writeUInt16LE(0xa5ec);
  stream.writeUInt16LE(193, 2);
  stream.writeUInt32LE(sample.length, 76);
  stream.writeUInt32LE(21, 422);
  stream.write(sample, 1024, "utf16le");
  table[0] = 2;
  table.writeUInt32LE(16, 1);
  table.writeUInt32LE(sample.length, 9);
  table.writeUInt32LE(1024, 15);
  CFB.utils.cfb_add(legacy, "WordDocument", stream);
  CFB.utils.cfb_add(legacy, "0Table", table);
  fs.writeFileSync(
    path.join(dir, "Legacy.doc"),
    CFB.write(legacy, { type: "buffer" }),
  );
  await open("Legacy.doc");
  await p.locator(".page").waitFor();
  assert.match(await p.locator(".page").innerText(), /Legacy paragraph বাংলা/);
  await p.getByTitle("Home").click();
  await open("Exchange.docx");
  await p.locator(".page td").first().click();
  await click("Table tools");
  await click("Merge right");
  assert.equal(
    await p.locator(".page td").first().getAttribute("colspan"),
    "2",
  );
  await click("Split cell");
  await click("Banded rows");
  await click("Repeat header");
  await click("Table tools");
  await p.locator(".page").press("Control+End");
  await click("Language & input");
  await label("Document language").selectOption("1");
  await p.locator(".glyphs button").first().click();
  await p.locator(".page").press("Control+End");
  await p.keyboard.insertText(" ꯃꯤꯇꯩ বাংলা");
  await shot("Input");
  await click("Language & input");
  await click("Graphics");
  await label("Graphic shape").selectOption("Arrow");
  await p.getByPlaceholder("Graphic label").fill("Studio");
  await click("Insert graphic");
  await p.locator(".page img").last().click();
  await click("Rotate right");
  await click("Rotate left");
  await click("Crop edges");
  await p.getByLabel("Top %").fill("5");
  await click("Apply crop");
  await click("left");
  await label("Picture anchor").selectOption("margin");
  await label("Text wrap").selectOption("tight");
  await label("Picture gap").fill("6");
  assert.equal(
    await p.locator(".page img").last().getAttribute("data-anchor"),
    "margin",
  );
  assert.equal(
    await p.locator(".page img").last().getAttribute("data-gap"),
    "6",
  );
  await click("Done editing picture");
  await p.getByTitle("Focus mode").click();
  await p.keyboard.press("Escape");
  await p.getByTitle("Find", { exact: true }).click();
  await p.getByPlaceholder("Find text").fill("Quarterly");
  await click("Next");
  await click("Review");
  await click("Comments (0)");
  await p.getByPlaceholder("Write a comment").fill("Check these figures");
  await click("Add comment");

  await click("Reply");
  await p.getByPlaceholder("Write a comment").fill("Checked today");
  await click("Post reply");
  await shot("Comments");
  await click("Track changes");
  await p.locator(".page").press("Control+End");
  await p.keyboard.type(" Inserted");
  await click("Reject");
  assert.doesNotMatch(await p.locator(".page").innerText(), /Inserted/);
  await click("Accept all");
  await click("Review");
  await p.getByTitle("Close tools").click();
  for (const ext of ["docx", "odt", "rtf", "epub"]) await save(ext);
  await p.getByTitle("Home").click();
  await open("Edited.docx");
  await p.locator(".page [data-comment]").first().waitFor();
  assert.match(
    await p
      .locator(".page [data-comment]")
      .first()
      .getAttribute("data-comment"),
    /Checked today/,
  );
  for (const ext of ["odt", "rtf"]) {
    await p.getByTitle("Home").click();
    await open("Edited." + ext);
    await p.locator(".page").waitFor();
    assert.match(await p.locator(".page").innerText(), /Quarterly/);
    assert.match(await p.locator(".page").innerText(), /ꯃꯤꯇꯩ/);
  }
  await p.getByTitle("Home").click();
  await click("Field Notes");
  await click("Book layout");
  await p.getByLabel("Crop marks").check();
  await p.getByLabel("Booklet order").check();
  await p.getByLabel("Chapter headers").check();
  await p.waitForFunction(
    () => !document.querySelector(".book .primary").disabled,
  );
  await shot("Booklet");
  await p.exposeFunction("testPrint", async () =>
    Array.from(await p.pdf({ preferCSSPageSize: true, printBackground: true })),
  );
  await p.exposeFunction("testSave", (bytes) =>
    fs.writeFileSync(path.join(dir, "booklet.pdf"), Buffer.from(bytes)),
  );
  await p.evaluate(() => {
    window.office = {
      printBytes: async () => new Uint8Array(await window.testPrint()),
      save: (n, b) => window.testSave(Array.from(b)),
    };
  });
  await click("Export book PDF");
  for (let i = 0; i < 60 && !fs.existsSync(path.join(dir, "booklet.pdf")); i++)
    await p.waitForTimeout(200);
  assert.ok(fs.existsSync(path.join(dir, "booklet.pdf")));
  for (const ext of ["epub", "odt", "docx", "rtf"]) {
    const text = execFileSync(
      "pandoc",
      ["-f", ext, "-t", "plain", path.join(dir, "Edited." + ext)],
      { encoding: "utf8" },
    );
    assert.match(text, /Quarterly/);
  }
  console.log("Writer checks passed");
} catch (e) {
  await shot("Failure");
  console.log((await p.locator("body").innerText()).slice(-500));
  throw e;
} finally {
  await browser.close();
}
