import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import { setTimeout as delay } from "node:timers/promises";
export async function writer32(p, dir, native) {
  const open = (file) =>
    p.locator("main>input").setInputFiles(path.join(dir, file));
  const home = () => p.getByTitle("Home", { exact: true }).click();
  const tab = (t) =>
    p.locator(".wrNav nav").getByText(t, { exact: true }).click();
  const action = (t) =>
    p.locator(".wrStrip").getByRole("button", { name: t, exact: true }).click();
  const dialog = p.locator(".wxDialog"),
    page = p.locator(".manuscriptStage .page");
  const apply = () => dialog.getByText("Apply", { exact: true }).click();
  fs.writeFileSync(
    path.join(dir, "Letterhead.txt"),
    "Northwind Studio\nQuarterly bulletin",
  );
  await open("Letterhead.txt");
  await page.waitFor();
  await tab("Design");
  for (const [name, value] of [
    ["Watermark", "FOR REVIEW"],
    ["Page color", "#fffbea"],
    ["Page borders", "#234b75"],
  ]) {
    await action(name);
    await dialog.locator("input").fill(value);
    await apply();
  }
  await tab("Layout");
  await action("Line numbers");
  await p.locator(".wxGutter span").first().waitFor();
  await tab("View");
  await action("Split view");
  await p.locator(".wrSplit").waitFor();
  await action("Split view");
  await action("Read mode");
  assert.equal(await page.getAttribute("contenteditable"), "false");
  await action("Print mode");
  assert.equal(await page.getAttribute("contenteditable"), "true");
  await tab("Insert");
  await action("Cover page");
  await dialog.locator("input").fill("Office bulletin");
  await apply();
  await page.locator("h1").first().waitFor();
  await page.locator("h1").first().click();
  await tab("Home");
  await action("Paragraph borders");
  await apply();
  await action("Shading");
  await apply();
  await tab("References");
  await action("Manage sources");
  for (const [i, v] of [
    "A. Morgan",
    "2025",
    "Design guide",
    "Studio Press",
  ].entries())
    await dialog.locator("input").nth(i).fill(v);
  await dialog.getByText("Add source", { exact: true }).click();
  await dialog.getByText("Cite", { exact: true }).waitFor();
  await dialog.getByTitle("Close dialog").click();
  await page.press("Control+End");
  await action("Bibliography");
  await dialog.getByText("Insert bibliography", { exact: true }).click();
  assert.match(await page.innerText(), /Studio Press/);
  const dest = path.join(dir, "Letterhead.docx"),
    download = native ? null : p.waitForEvent("download");
  await p.locator(".dochead").getByText("Export", { exact: true }).click();
  await p.locator(".menu").getByText("DOCX", { exact: true }).click();
  if (!native) await (await download).saveAs(dest);
  // Electron creates the file before the asynchronous write finishes.
  // Wait for the end-of-central-directory record, then verify every entry.
  for (let k = 0; k < 150; k++) {
    if (fs.existsSync(dest)) {
      const bytes = fs.readFileSync(dest);
      if (
        bytes.length >= 22 &&
        bytes.readUInt32LE(bytes.length - 22) === 0x06054b50
      )
        break;
    }
    await delay(100);
  }
  const zip = await JSZip.loadAsync(fs.readFileSync(dest), {
    checkCRC32: true,
  });
  const xml = await zip.file("word/document.xml").async("string");
  for (const pattern of [
    /w:background[^>]*fffbea/i,
    /w:pgBorders/,
    /w:pBdr/,
    /d9eafa/i,
    /234b75/i,
    /w:lnNumType/,
    /Office bulletin/,
    /Studio Press/,
  ])
    assert.match(xml, pattern);
  const h = await zip.file(/word\/header\d+\.xml/)[0].async("string");
  assert.match(h, /OmegaWatermark/);
  assert.match(h, /FOR REVIEW/);
  await home();
  await open("Letterhead.docx");
  await page.waitFor();
  const art = await page.evaluate((e) => [
    e.style.backgroundColor,
    e.style.outlineColor,
    e.style.backgroundImage.startsWith("url("),
  ]);
  assert.deepEqual(art, ["rgb(255, 251, 234)", "rgb(35, 75, 117)", true]);
  await tab("Design");
  await action("Watermark");
  assert.equal(await dialog.locator("input").inputValue(), "FOR REVIEW");
  await dialog.getByTitle("Close dialog").click();
  await p.screenshot({ path: path.join(dir, "WriterDesign.png") });
  await home();
  console.log(
    "Writer page design, line numbers, views and bibliography DOCX checks passed",
  );
}
