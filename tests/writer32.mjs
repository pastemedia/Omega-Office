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
  const before = await page.innerHTML();
  await action("Immersive reader");
  const reader = p.locator(".readingSurface");
  assert.match(await reader.locator("article").innerText(), /Northwind Studio/);
  await reader.getByLabel("Reading theme").selectOption("Sepia");
  await reader.getByText("Text spacing").click();
  await reader.getByText("Exit reader").click();
  assert.equal(await page.innerHTML(), before);
  await action("Side by side");
  const compare = p.getByLabel("Compare document");
  const option = await compare
    .locator("option")
    .evaluateAll(
      (nodes) => nodes.find((n) => n.textContent === "Field Notes")?.value,
    );
  assert.ok(option);
  await compare.selectOption(option);
  assert.match(await p.locator(".wrSplit .page").innerText(), /Field Notes/);
  await compare.selectOption("");
  await p.getByTitle("Synchronous scrolling").click();
  const panes = p.locator(".manuscriptStage,.wrSplit .stage");
  await panes.evaluateAll((nodes) =>
    nodes.forEach(
      (node) => (node.firstElementChild.style.minHeight = "2400px"),
    ),
  );
  for (const i of [0, 1]) {
    await panes
      .nth(i)
      .evaluate((n, value) => (n.scrollTop = value), (i + 1) * 300);
    await p.waitForFunction(
      ({ i }) =>
        document.querySelectorAll(".manuscriptStage,.wrSplit .stage")[1 - i]
          .scrollTop >
        100 + i * 300,
      { i },
    );
  }
  await p.getByTitle("Reset window position").click();
  await panes.evaluateAll((nodes) =>
    nodes.forEach((node) => (node.firstElementChild.style.minHeight = "")),
  );
  await action("Side by side");
  console.log(
    "Reading preferences and synchronized side-by-side documents passed",
  );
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
  await page.press("Control+End");
  await action("Insert endnote");
  await p.getByLabel("Note text", { exact: true }).fill("Private annotation");
  await dialog.getByText("Save note").click();
  await page.locator("sup[data-endnote]").waitFor();
  await action("Show notes");
  await p.getByLabel("Note type", { exact: true }).selectOption("note");
  await dialog.getByText("Save note").click();
  await page.locator("sup[data-note]").waitFor();
  await page.press("Control+End");
  await p.keyboard.type(" Reference");
  await action("Insert endnote");
  await p.getByLabel("Note text", { exact: true }).fill("Research appendix");
  await dialog.getByText("Save note").click();
  await page.press("Control+End");
  await action("Manage sources");
  for (const [i, v] of [
    "A. Morgan",
    "2025",
    "Design guide",
    "Studio Press",
  ].entries())
    await dialog.locator("input").nth(i).fill(v);
  await dialog.getByText("Add source", { exact: true }).click();
  await dialog.getByText("Cite", { exact: true }).click();
  await page.locator("[data-cite]").waitFor();
  await page.press("Control+End");
  await action("Bibliography");
  await dialog.getByText("Insert bibliography", { exact: true }).click();
  assert.match(await page.innerText(), /Studio Press/);
  await action("Manage sources");
  await dialog.getByText("Edit", { exact: true }).click();
  await dialog.getByLabel("year", { exact: true }).fill("2026");
  await dialog.getByText("Save source").click();
  await dialog.getByTitle("Close dialog").click();
  assert.match(await page.locator("[data-cite]").innerText(), /2026/);
  assert.match(await page.locator("[data-generated-row]").innerText(), /2026/);
  await page.press("Control+End");
  await tab("Insert");
  await action("Shapes");
  await dialog.getByText("Diamond", { exact: true }).click();
  await page.locator("img").waitFor();
  await tab("Layout");
  await action("Selection pane");
  await p.locator(".wxPicture").first().click();
  await action("Align picture right");
  await p.getByLabel("Picture anchor", { exact: true }).selectOption("margin");
  await p.getByLabel("Text wrap", { exact: true }).selectOption("behind");
  await action("Send to back");
  await action("Edit drawing");
  await dialog.getByLabel("Label", { exact: true }).fill("Review");
  await dialog.getByLabel("fill", { exact: true }).fill("#246b54");
  await dialog.getByText("Save drawing").click();
  await action("Rotate right");
  await action("Flip horizontally");
  await tab("Insert");
  await page.press("Control+End");
  await action("Icons");
  await dialog.getByPlaceholder("Search icons").fill("Star");
  await dialog.getByTitle("Star", { exact: true }).click();
  await page.locator('img[alt="Star"]').waitFor();
  await page.press("Control+End");
  await action("Diagram gallery");
  const steps = dialog.getByLabel("Diagram steps");
  await steps.fill("Draft");
  assert.ok(
    await dialog
      .getByText("Insert diagram", { exact: true })
      .last()
      .isDisabled(),
  );
  await steps.fill("Draft\nEdit & proof\nPrint\nDeliver");
  const previews = new Set();
  for (const kind of ["Process", "Matrix", "Hierarchy", "Timeline", "Cycle"]) {
    await dialog.getByLabel("Drawing layout").selectOption(kind);
    previews.add(await dialog.locator("img").getAttribute("src"));
  }
  assert.equal(previews.size, 5);
  await p.screenshot({ path: path.join(dir, "Gallery.png") });
  await dialog.getByRole("button", { name: "Insert diagram" }).click();
  await page.locator('img[alt^="Cycle"]').waitFor();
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
  assert.ok(xml.includes("drawingData"), "Missing editable drawing data");
  assert.ok(xml.includes('rot="5400000"'));
  assert.ok(/flipH="(true|1)"/.test(xml));
  assert.match(xml, /wp:wrapNone/);
  assert.match(xml, /behindDoc="(?:1|true)"/);
  assert.match(xml, /w:endnoteReference/);
  assert.match(xml, /CITATION Omega/);
  assert.match(
    await zip.file("word/endnotes.xml").async("string"),
    /Research appendix/,
  );
  assert.match(
    await zip.file("word/footnotes.xml").async("string"),
    /Private annotation/,
  );
  assert.match(await zip.file("customXml/item1.xml").async("string"), /2026/);
  const h = await zip.file(/word\/header\d+\.xml/)[0].async("string");
  assert.match(h, /OmegaWatermark/);
  assert.match(h, /FOR REVIEW/);
  await home();
  await open("Letterhead.docx");
  await page.waitFor();
  assert.equal(
    await page.locator("sup[data-endnote]").getAttribute("data-endnote"),
    "Research appendix",
  );
  assert.equal(
    await page.locator("sup[data-note]").getAttribute("data-note"),
    "Private annotation",
  );
  assert.match(await page.locator("[data-cite]").innerText(), /2026/);
  assert.equal(await page.locator("img").count(), 3);
  const picture = page.locator("img").first();
  assert.equal(await picture.getAttribute("data-align"), "right");
  assert.equal(await picture.getAttribute("data-flow"), "behind");
  assert.equal(await picture.getAttribute("data-anchor"), "margin");
  assert.equal(await picture.getAttribute("data-rotation"), "90");
  assert.equal(await picture.getAttribute("data-flip-h"), "1");
  assert.equal(
    JSON.parse(await picture.getAttribute("data-drawing")).fill,
    "#246b54",
  );
  await tab("Layout");
  await action("Selection pane");
  await p.locator(".wxPicture").last().click();
  await action("Edit drawing");
  assert.equal(await steps.inputValue(), "Draft\nEdit & proof\nPrint\nDeliver");
  await dialog.getByLabel("Drawing layout").selectOption("Hierarchy");
  await dialog.getByText("Save drawing").click();
  await page.locator('img[alt^="Hierarchy"]').waitFor();
  console.log(
    "Drawing gallery, rotation, flip and editing after DOCX reopening passed",
  );
  console.log("Picture selection, wrapping and DOCX anchor restoration passed");
  await tab("References");
  await action("Manage sources");
  await dialog.locator("select").selectOption("MLA");
  await dialog.getByTitle("Close dialog").click();
  assert.equal(await page.locator("[data-cite]").innerText(), "(A. Morgan)");
  console.log(
    "Linked citations, source editing, endnotes and footnote conversion passed",
  );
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
