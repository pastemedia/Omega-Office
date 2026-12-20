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
  const py = (code) =>
    execFileSync("python", [
      "-c",
      "import os;os.chdir(" + JSON.stringify(dir) + ")\n" + code,
    ]);
  py(`
from docx import Document
from openpyxl import Workbook
from zipfile import ZipFile
d=Document()
d.add_paragraph("Original passage")
d.add_paragraph("New page").paragraph_format.page_break_before=True
d.sections[0].header.paragraphs[0].text="Retain header"
d.save("Book.docx")
w=Workbook()
s=w.active
s.title="Orders"
s.append(["Key","Price"])
s.append(["Red",50])
s.append(["Blue",100])
s.append(["Green",150])
r=w.create_sheet("Names")
r.append(["Key","Region"])
r.append(["Red","East"])
r.append(["Red","West"])
r.append(["Blue","South"])
s["C1"]='=XMATCH(100,B2:B4)'
s["C2"]='=TEXTAFTER("a b"," ")'
s["C3"]='=TEXTBEFORE("a b"," ")'
s["C4"]='=CONCAT(A2:A4)'
s["D1"]='=TAKE(B2:B4,-2)'
s["E1"]='=DROP(B2:B4,1)'
s["F1"]='=VSTACK(B2:B4,B2:B4)'
s["G1"]='=HSTACK(B2:B4,B2:B4)'
s["I1"]='=CHOOSEROWS(B2:B4,3,1)'
s["J1"]='=CHOOSECOLS(A2:B4,2)'
w.save("Orders.xlsx")
with ZipFile("Orders.xlsx") as a,ZipFile("Preserve.xlsm","w") as b:
 for k in a.namelist():
  v=a.read(k)
  if k=="[Content_Types].xml": v=v.replace(b"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml",b"application/vnd.ms-excel.sheet.macroEnabled.main+xml")
  b.writestr(k,v)
 b.writestr("xl/vbaProject.bin",b"opaque test marker")
 b.writestr("xl/model/item.data",b"opaque model marker")
`);
  async function copy(name) {
    const result = p.waitForEvent("download");
    await click("Save edited copy");
    await (await result).saveAs(path.join(dir, name));
  }
  await label("Original Office file").setInputFiles(
    path.join(dir, "Book.docx"),
  );
  await p.getByTitle("Original passage").fill("Revised passage");
  await copy("Revised.docx");
  await label("Original Office file").setInputFiles(
    path.join(dir, "Preserve.xlsm"),
  );
  await p.getByText(/Power Pivot data retained/).waitFor();
  await label("Orders · B2").fill("77");
  await label("Orders · A2").fill("Coral");
  assert.equal(await label("Orders · C1").count(), 0);
  await shot("Copy");
  await copy("Revised.xlsm");
  py(`
from zipfile import ZipFile
from docx import Document
from openpyxl import load_workbook
for a,b,changed in [("Book.docx","Revised.docx",["word/document.xml"]),("Preserve.xlsm","Revised.xlsm",["xl/workbook.xml","xl/worksheets/sheet1.xml"])]:
 with ZipFile(a) as x,ZipFile(b) as y:
  for k in x.namelist():
   if k not in changed: assert x.read(k)==y.read(k),k
assert Document("Revised.docx").paragraphs[0].text=="Revised passage"
s=load_workbook("Revised.xlsm").active
assert s["B2"].value==77 and s["A2"].value=="Coral"
assert s["C1"].value=="=XMATCH(100,B2:B4)"
`);
  await open("Preserve.xlsm");
  await p.getByText(/Power Pivot data is omitted/).first().waitFor();
  await home();
  await open("Book.docx");
  await p.locator(".page").waitFor();
  await click("Book layout");
  await p.locator(".leaf").nth(1).waitFor();
  assert.match(await p.locator(".leaf").nth(1).innerText(), /New page/);
  await p.reload();
  await open("Orders.xlsx");
  await p.locator(".sheetTabs").getByText("Orders").waitFor();
  for (const [k, v] of Object.entries({
    C1: "2",
    C2: "b",
    C3: "a",
    C4: "RedBlueGreen",
    D2: "150",
    E1: "100",
    F6: "150",
    H3: "150",
    I1: "150",
    J2: "100",
  })) {
    assert.equal(await label(k).inputValue(), v, k);
  }
  await click("Data");
  await label("Range").fill("A1:B4");
  await click("Transform data");
  await label("Operation").selectOption("Left join");
  await label("Related range").fill("A1:B4");
  await click("Add step");
  await shot("Join");
  await click("Load to new sheet");
  await p.locator(".sheetTabs").getByText("Query 1").waitFor();
  assert.equal(await label("C3").inputValue(), "West");
  assert.equal(await label("A5").inputValue(), "Green");
  await save("xlsx");
  py(`
from openpyxl import load_workbook
w=load_workbook("Edited.xlsx",data_only=True)
s=w["Orders"]
assert s["C1"].value==2 and s["C4"].value=="RedBlueGreen"
assert s["H3"].value==150 and s["I1"].value==150
assert w["Query 1"]["C3"].value=="West"
`);
  console.log(
    "Office copy preservation, page breaks, modern formulas and joins passed",
  );
} catch (e) {
  await shot("Failure");
  console.log((await p.locator("body").innerText()).slice(-370));
  throw e;
} finally {
  await browser.close();
}
