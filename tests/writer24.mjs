import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { Document, Paragraph, Packer } from "docx";
export async function writer24(p, dir, native) {
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const home = () => p.getByTitle("Home", { exact: true }).click();
  const load = (f) => p.locator("main>input").setInputFiles(path.join(dir, f));
  const fixture = await Packer.toBuffer(
    new Document({ sections: [{ children: [new Paragraph("Sample")] }] }),
  );
  const z = await JSZip.loadAsync(fixture);
  async function replace(file, re, s) {
    z.file(file, (await z.file(file).async("string")).replace(re, s));
  }
  z.file(
    "word/theme/theme1.xml",
    '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:themeElements><a:clrScheme name="Office"><a:accent1><a:srgbClr val="336699"/></a:accent1><a:accent2><a:srgbClr val="000000"/></a:accent2></a:clrScheme><a:fontScheme name="Office"><a:majorFont><a:latin typeface="Georgia"/></a:majorFont></a:fontScheme></a:themeElements></a:theme>',
  );
  await replace(
    "[Content_Types].xml",
    "</Types>",
    '<Override PartName="/word/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/></Types>',
  );
  await replace(
    "word/_rels/document.xml.rels",
    "</Relationships>",
    '<Relationship Id="rIdTheme" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/></Relationships>',
  );
  await replace(
    "word/styles.xml",
    "</w:styles>",
    `
 <w:style w:type="table" w:styleId="BaseGrid"><w:name w:val="Base Grid"/><w:tblPr><w:tblBorders><w:top w:val="double" w:sz="16" w:themeColor="accent1"/><w:insideH w:val="dotted" w:sz="8" w:color="006600"/></w:tblBorders></w:tblPr>
 <w:tblStylePr w:type="band1Horz"><w:tcPr><w:shd w:themeFill="accent2" w:themeFillTint="80"/></w:tcPr></w:tblStylePr></w:style>
 <w:style w:type="table" w:styleId="Grid"><w:name w:val="Grid"/><w:basedOn w:val="BaseGrid"/><w:tblStylePr w:type="firstRow"><w:tcPr><w:shd w:themeFill="accent1"/></w:tcPr></w:tblStylePr></w:style></w:styles>`,
  );
  const cell = (s, pr = "", extra = "") =>
    `<w:tc><w:tcPr>${pr}</w:tcPr><w:p><w:r><w:t>${s}</w:t></w:r></w:p>${extra}</w:tc>`;
  const nested = `<w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="1500"/></w:tblGrid><w:tr>${cell("Inside", '<w:shd w:fill="FFCC00"/>')}</w:tr></w:tbl><w:p/>`;
  await replace(
    "word/document.xml",
    /<w:p>.*?<\/w:p>/s,
    `
 <w:p><w:r><w:rPr><w:rFonts w:asciiTheme="majorAscii"/><w:color w:val="FFFFFF" w:themeColor="accent1"/></w:rPr><w:t>Palette</w:t></w:r></w:p>
 <w:tbl><w:tblPr><w:tblStyle w:val="Grid"/><w:tblLook w:firstRow="1" w:noHBand="0"/></w:tblPr><w:tblGrid><w:gridCol w:w="2400"/><w:gridCol w:w="2400"/></w:tblGrid>
 <w:tr>${cell("Heading")}${cell("Total")}</w:tr>
 <w:tr>${cell("One", "", nested)}${cell("Two", '<w:shd w:fill="AAEECC"/>')}</w:tr>
 <w:tr>${cell("Three")}${cell("Four")}</w:tr></w:tbl>`,
  );
  fs.writeFileSync(
    path.join(dir, "Theme.docx"),
    await z.generateAsync({ type: "nodebuffer" }),
  );
  async function check() {
    await p.getByText("Palette", { exact: true }).first().waitFor();
    const result = await p
      .locator(".page table")
      .first()
      .evaluate((t) => {
        const s = (y, x) => t.rows[y].cells[x].style;
        const text = document.querySelector(".page p span").style;
        return [
          text.fontFamily,
          text.color,
          s(0, 0).backgroundColor,
          s(0, 0).borderTopStyle,
          s(0, 0).borderBottomStyle,
          s(1, 0).backgroundColor,
          s(1, 1).backgroundColor,
          t.querySelector("table").querySelector("td").style.backgroundColor,
          s(2, 0).backgroundColor,
        ];
      });
    assert.deepEqual(result, [
      "Georgia",
      "rgb(51, 102, 153)",
      "rgb(51, 102, 153)",
      "double",
      "dotted",
      "rgb(127, 127, 127)",
      "rgb(170, 238, 204)",
      "rgb(255, 204, 0)",
      "",
    ]);
  }
  await load("Theme.docx");
  await check();
  await p.locator(".page td").first().click();
  await click("Table tools");
  await click("Cell borders");
  await p.getByLabel("Cell edge", { exact: true }).selectOption("left");
  await p.getByLabel("Cell line", { exact: true }).selectOption("dashed");
  await click("Apply cell border");
  await click("Table tools");
  const dest = path.join(dir, "StyledTable.docx"),
    download = native ? null : p.waitForEvent("download");
  await click("Export");
  await click("DOCX");
  if (!native) await (await download).saveAs(dest);
  for (let i = 0; i < 100 && !fs.existsSync(dest); i++)
    await new Promise((r) => setTimeout(r, 100));
  const xml = await (
    await JSZip.loadAsync(fs.readFileSync(dest))
  )
    .file("word/document.xml")
    .async("string");
  assert.match(xml, /<w:left [^>]*w:val="dashed"/);
  assert.match(xml, /<w:top [^>]*w:sz="16"/);
  await home();
  await load("StyledTable.docx");
  await check();
  const exported = await JSZip.loadAsync(fs.readFileSync(dest));
  assert.match(
    await exported.file("word/styles.xml").async("string"),
    /w:tblStylePr w:type="band1Horz"/,
  );
  assert.match(xml, /w:themeColor="accent1"/);
  assert.ok(exported.file("word/theme/theme1.xml"));
  await click("Typography & styles");
  await click("Document theme");
  await p
    .locator(".page td")
    .first()
    .evaluate((el) => {
      const text = document
        .createTreeWalker(el, NodeFilter.SHOW_TEXT)
        .nextNode();
      const selection = getSelection();
      selection.setBaseAndExtent(text, 0, text, text.length);
      el.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true }));
    });
  await click("Link selected text");
  assert.equal(
    await p.locator(".page td [data-theme-face=minor]").first().textContent(),
    "Heading",
  );
  await p.getByLabel("Theme major", { exact: true }).fill("Cambria");
  await p.getByLabel("Theme accent1", { exact: true }).fill("#aa2277");
  await click("Apply theme");
  const outer = p.locator(".page table").first();
  assert.deepEqual(
    await p
      .locator(".page p span")
      .first()
      .evaluate((el) => [el.style.fontFamily, el.style.color]),
    ["Cambria", "rgb(170, 34, 119)"],
  );
  assert.equal(
    await outer.evaluate((t) => t.rows[0].cells[0].style.backgroundColor),
    "rgb(170, 34, 119)",
  );
  await click("Typography & styles");
  await p.locator(".page td").first().click();
  await click("Table tools");
  await click("Add row");
  assert.deepEqual(
    await outer.evaluate((t) => [
      t.rows.length,
      t.rows[1].cells[0].style.backgroundColor,
      t.rows[2].cells[0].style.backgroundColor,
      t.rows[2].cells[1].style.backgroundColor,
      t.rows[3].cells[0].style.backgroundColor,
    ]),
    [4, "rgb(127, 127, 127)", "", "rgb(170, 238, 204)", "rgb(127, 127, 127)"],
  );
  await home();
  console.log("Live theme and conditional table styles passed");
  console.log("Word theme, nested tables and independent borders passed");
}
