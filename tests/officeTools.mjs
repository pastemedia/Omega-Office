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
  await click("Word tools");
  await click("Paragraphs");
  const last = p.locator(".page p").last();
  await last.click();
  await p.keyboard.press("Control+End");
  await p.keyboard.press("Enter");
  await p.keyboard.type("Paragraph sample");
  await p.keyboard.press("Control+a");
  await label("Left indent (pt)").fill("24");
  await label("Right indent (pt)").fill("12");
  await label("Space before (pt)").fill("6");
  await label("Space after (pt)").fill("9");
  await label("First line (pt)").fill("-12");
  await label("Spacing rule").selectOption("exact");
  await label("Paragraph line spacing").fill("18");
  await click("Apply to selection");
  await shot("Paragraphs");
  await save("docx");
  execFileSync("python", [
    "-c",
    `
from docx import Document
doc=Document("${dir}/Edited.docx")
ps=[p for p in doc.paragraphs if p.text and not p.style.name.startswith("Heading")]
assert len(ps)>=2
for p in ps[-2:]:
 f=p.paragraph_format
 assert (f.left_indent.pt,f.right_indent.pt,f.first_line_indent.pt)==(24,12,-12),p.text
 assert (f.space_before.pt,f.space_after.pt,f.line_spacing.pt)==(6,9,18)
`,
  ]);
  await open("Edited.docx");
  await p.locator(".tabs").getByText("Edited", { exact: true }).waitFor();
  assert.equal(
    await last.evaluate((el) => getComputedStyle(el).lineHeight),
    "24px",
  );
  assert.equal(
    await last.evaluate((el) => getComputedStyle(el).textIndent),
    "-16px",
  );
  execFileSync("python", [
    "-c",
    `
from docx import Document
d=Document()
d.add_heading("North",1)
d.add_paragraph("North text")
d.add_heading("South",1)
d.add_paragraph("South text")
d.add_heading("Details",2)
d.add_paragraph("Details text")
d.save("${dir}/Outline.docx")
`,
  ]);
  await open("Outline.docx");
  await p.locator(".tabs").getByText("Outline", { exact: true }).waitFor();
  await p.locator(".writerTools").getByText("Review", { exact: true }).click();
  await p.getByTitle("up · South").click();
  assert.deepEqual(await p.locator(".page p").allTextContents(), [
    "South text",
    "Details text",
    "North text",
  ]);
  await p.getByTitle("demote · South").click();
  assert.equal(await p.locator(".page h3").innerText(), "Details");
  await shot("Outline");
  fs.renameSync(path.join(dir, "Edited.docx"), path.join(dir, "Layout.docx"));
  await save("docx");
  execFileSync("python", [
    "-c",
    `
from docx import Document
p=Document("${dir}/Edited.docx").paragraphs
assert [x.text for x in p if x.text]==["South","South text","Details","Details text","North","North text"]
assert [x.style.name for x in p if x.text=="Details"]==["Heading 3"]
`,
  ]);
  await home();
  await click("Project Budget");
  await click("Formulas");
  await click("Goal Seek");
  await label("Set cell").fill("B7");
  await label("To value").fill("15000");
  await label("By changing cell").fill("B2");
  await click("Find solution");
  await p.getByText(/B2 = 3800/).waitFor();
  assert.equal(await label("B2").inputValue(), "3200");
  await shot("GoalSeek");
  await click("Apply solution");
  assert.equal(await label("B2").inputValue(), "3800");
  await click("Cells");
  await click("Paste Special");
  async function paste(from, to, mode) {
    await label("Range").fill(from);
    await label("Paste destination").fill(to);
    await label("Paste mode").selectOption(mode);
    await click("Paste range");
  }
  await paste("B2:B7", "D2", "All");
  assert.equal(await label("D7").inputValue(), "15000");
  await label("Transpose").check();
  await paste("B2:B3", "E2", "Values");
  assert.equal(await label("F2").inputValue(), "1800");
  await label("Transpose").uncheck();
  await paste("B2:B3", "D2", "Add");
  assert.equal(await label("D2").inputValue(), "7600");
  await shot("PasteSpecial");
  await paste("B6:B7", "D6", "Multiply");
  assert.equal(await label("D6").inputValue(), "2800");
  await label("Range").fill("C3");
  await click("Freeze above and left");
  await label("Go to cell").fill("AZ500");
  await label("Go to cell").press("Enter");
  await label("AZ500").waitFor();
  await p.waitForTimeout(350);
  assert.equal(await label("B2").inputValue(), "3800");
  const box = await label("B2").boundingBox();
  assert.ok(
    box.x > 0 && box.x < 420 && box.y > 0 && box.y < 480,
    JSON.stringify(box),
  );
  const headers = await p.locator(".sheetGrid").evaluate((grid) => {
    const rect = grid.getBoundingClientRect();
    const b = grid.querySelector('[data-cell="B2"]').getBoundingClientRect();
    const top = grid.querySelector("thead th").getBoundingClientRect();
    return [
      document.elementFromPoint(b.x + 12, top.y + 10)?.textContent.trim(),
      document.elementFromPoint(top.x + 12, b.y + 10)?.textContent.trim(),
    ];
  });
  assert.deepEqual(headers, ["B", "2"]);
  await shot("Freeze");
  await save("xlsx");
  execFileSync("python", [
    "-c",
    `
from openpyxl import load_workbook
s=load_workbook("${dir}/Edited.xlsx").active
assert s.freeze_panes=="C3",s.freeze_panes
assert s["B7"].value=="=SUM(B2:B6)"
assert s["D7"].value=="=SUM(D2:D6)",s["D7"].value
assert s["B2"].value==3800 and s["D2"].value==7600
assert s["E2"].value==3800 and s["F2"].value==1800
`,
  ]);
  console.log(
    "Paragraph formatting, DOCX round trip, Goal Seek, Paste Special and XLSX passed",
  );
} catch (e) {
  await shot("Failure");
  console.log((await p.locator("body").innerText()).slice(-460));
  throw e;
} finally {
  await browser.close();
}
