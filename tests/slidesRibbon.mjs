import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { preview } from "vite";
import { chromium } from "playwright-core";
import fs from "node:fs";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "slides-"));
console.log(dir);
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
});
const p = await browser.newPage({ viewport: { width: 1440, height: 920 } });
p.setDefaultTimeout(10000);
p.on("pageerror", console.log);
try {
  await p.goto(server.resolvedUrls.local[0]);
  await p.getByText("Field Notes", { exact: true }).first().waitFor();
  await p.getByText("Studio Portfolio", { exact: true }).first().click();
  const tab = (name) =>
    p.locator(".prNav nav").getByText(name, { exact: true }).click();
  const tool = (name) =>
    p.locator(".prBand").getByTitle(name, { exact: true }).click();
  const first = p.locator(".slides .item").first();
  const verify = async () => {
    await first.waitFor();
    assert.deepEqual(
      await first.evaluate((el) => {
        const s = getComputedStyle(el);
        return [
          s.fontFamily,
          s.fontWeight,
          s.fontStyle,
          s.textDecorationLine,
          s.textAlign,
        ];
      }),
      ["Georgia", "400", "italic", "underline", "center"],
    );
  };
  await first.click();
  await p.getByLabel("Slide font", { exact: true }).selectOption("Georgia");
  for (const x of ["Italic", "Underline", "Bold", "Text center"]) await tool(x);
  await verify();
  await p.getByLabel("New slide layout").selectOption("Two columns");
  assert.equal(await p.locator(".slides .item").count(), 3);
  assert.equal(
    await first.evaluate((el) => getComputedStyle(el).color),
    "rgb(16, 24, 39)",
  );
  await tab("View");
  await tool("Slide sorter");
  await p.locator(".prSorter .rail button").first().click();
  await verify();
  await tab("Transitions");
  for (const effect of ["Box", "Plus", "Cover", "Wheel"]) {
    await tool(effect);
    await tool("Preview");
    const slide = p.locator(".present .slide");
    assert.equal(await slide.getAttribute("data-transition"), effect);
    assert.equal(
      await slide.evaluate((el) => getComputedStyle(el).animationName),
      "pr" + effect,
    );
    await p.keyboard.press("Escape");
  }
  await tab("File");
  const dl = p.waitForEvent("download");
  await tool("PPTX");
  const file = path.join(dir, "Ribbon.pptx");
  await (await dl).saveAs(file);
  await p.getByTitle("Home", { exact: true }).click();
  await p.locator("main>input").setInputFiles(file);
  await p.waitForFunction(
    () => document.querySelectorAll(".tabs>div").length === 2,
  );
  await verify();
  assert.equal(
    await p.getByLabel("Transition", { exact: true }).inputValue(),
    "Wheel",
  );
  console.log("Slides ribbon layout, sorter and PPTX formatting passed");
} finally {
  await browser.close();
  server.httpServer.close();
}
