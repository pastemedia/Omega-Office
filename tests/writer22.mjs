import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { Document, Paragraph, Packer } from "docx";

export async function writer22(p, dir, native) {
  const source = await Packer.toBuffer(
    new Document({ sections: [{ children: [new Paragraph("Replace")] }] }),
  );
  const zip = await JSZip.loadAsync(source);
  const styles = await zip.file("word/styles.xml").async("string");
  zip.file(
    "word/styles.xml",
    styles.replace(
      "</w:styles>",
      `
 <w:style w:type="paragraph" w:styleId="Parent"><w:name w:val="Parent"/>
 <w:pPr><w:keepNext/><w:keepLines/><w:pageBreakBefore/><w:widowControl/><w:spacing w:before="180" w:after="240"/></w:pPr>
 <w:rPr><w:sz w:val="30"/><w:color w:val="884422"/></w:rPr></w:style>
 <w:style w:type="paragraph" w:styleId="Child"><w:name w:val="Child"/><w:basedOn w:val="Parent"/><w:pPr><w:spacing w:after="300"/></w:pPr></w:style>
 <w:style w:type="character" w:styleId="EmphasisBase"><w:name w:val="Emphasis Base"/><w:rPr><w:i/></w:rPr></w:style>
 <w:style w:type="character" w:styleId="Feature"><w:name w:val="Feature"/><w:basedOn w:val="EmphasisBase"/><w:rPr><w:b/></w:rPr></w:style>
 </w:styles>`,
    ),
  );
  const xml = await zip.file("word/document.xml").async("string");
  const long = "X".repeat(3600);
  zip.file(
    "word/document.xml",
    xml.replace(
      /<w:p>.*?<\/w:p>/s,
      `
 <w:p><w:r><w:t>Opening</w:t></w:r></w:p>
 <w:p><w:pPr><w:pStyle w:val="Child"/><w:keepNext w:val="0"/></w:pPr>
 <w:r><w:rPr><w:rStyle w:val="Feature"/><w:color w:val="123456"/></w:rPr><w:t>Styled</w:t></w:r></w:p>
 <w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Before</w:t><w:br w:type="page"/><w:br w:type="page"/><w:t>After</w:t></w:r></w:p>
 <w:p><w:r><w:t>${long}</w:t></w:r></w:p>`,
    ),
  );
  const f = path.join(dir, "Inherited.docx");
  fs.writeFileSync(f, await zip.generateAsync({ type: "nodebuffer" }));
  await p.locator("main>input").setInputFiles(f);
  const styled = p.locator(".page p").filter({ hasText: "Styled" });
  const props = await styled.evaluate((n) => {
    const s = n.querySelector("span").style;
    return [
      n.style.breakBefore,
      n.style.breakInside,
      n.style.breakAfter,
      n.style.widows,
      n.style.marginTop,
      n.style.marginBottom,
      s.color,
      s.fontSize,
      s.fontWeight,
      s.fontStyle,
    ];
  });
  assert.deepEqual(props, [
    "page",
    "avoid",
    "",
    "2",
    "12px",
    "20px",
    "rgb(18, 52, 86)",
    "15pt",
    "bold",
    "italic",
  ]);
  assert.equal(await p.locator(".page hr[data-break]").count(), 2);
  await p.getByText("Book layout", { exact: true }).click();
  await p.waitForFunction(
    () => document.querySelector(".book .primary")?.disabled === false,
  );
  const pages = await p.locator(".typeset").allTextContents();
  assert.deepEqual(pages.slice(0, 3), ["Opening", "StyledBefore", ""]);
  assert.ok(pages.length > 4);
  assert.equal(pages.slice(3).join(""), "After" + long);
  await p.getByText("Edit pages", { exact: true }).click();
  await p
    .locator(".typeset [contenteditable]")
    .filter({ hasText: "Styled" })
    .fill("Revised style");
  await p.getByText("Finish editing", { exact: true }).click();
  await p.getByText("← Editor", { exact: true }).click();
  const revised = p
    .locator(".page span")
    .filter({ hasText: "Revised style" })
    .last();
  assert.equal(await revised.evaluate((el) => el.style.fontSize), "15pt");
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const field = (t) => p.getByLabel(t, { exact: true });
  await click("Typography & styles");
  await click("Linked styles");
  const select = (name) =>
    field("Edit definition").selectOption({ label: name });
  await select("Child · paragraph");
  assert.equal(
    await field("Parent style").locator("option:checked").innerText(),
    "Parent",
  );
  await select("Parent · paragraph");
  await field("Style Size (pt)").fill("19");
  await click("Update definition");
  assert.deepEqual(
    await revised.evaluate((el) => [el.style.fontSize, el.style.color]),
    ["19pt", "rgb(18, 52, 86)"],
  );
  await click("Typography & styles");
  const dest = path.join(dir, "Linked.docx");
  const result = native ? null : p.waitForEvent("download");
  await click("Export");
  await click("DOCX");
  if (!native) await (await result).saveAs(dest);
  for (let i = 0; i < 100 && !fs.existsSync(dest); i++)
    await new Promise((r) => setTimeout(r, 100));
  const linked = await JSZip.loadAsync(fs.readFileSync(dest));
  const definitions = await linked.file("word/styles.xml").async("string");
  const document = await linked.file("word/document.xml").async("string");
  assert.match(definitions, /w:name w:val="Parent".*?w:sz w:val="38"/s);
  assert.match(document, /w:pStyle w:val="Omega/);
  assert.match(document, /w:rStyle w:val="Omega/);
  await p.getByTitle("Home", { exact: true }).click();
  await p.locator("main>input").setInputFiles(dest);
  await revised.waitFor();
  assert.deepEqual(
    await revised.evaluate((el) => [el.style.fontSize, el.style.color]),
    ["19pt", "rgb(18, 52, 86)"],
  );
  await click("Typography & styles");
  await click("Linked styles");
  assert.deepEqual(
    await revised.evaluate((el) => [el.style.fontWeight, el.style.fontStyle]),
    ["bold", "italic"],
  );
  await select("Feature · character");
  assert.equal(
    await field("Parent style").locator("option:checked").innerText(),
    "Emphasis Base",
  );
  await select("Parent · paragraph");
  await field("Style Size (pt)").fill("17");
  await click("Update definition");
  assert.equal(await revised.evaluate((el) => el.style.fontSize), "17pt");
  console.log("Editable style hierarchy and DOCX reimport passed");
  await p.getByTitle("Home", { exact: true }).click();
  console.log(
    "Inherited DOCX styles, direct overrides, blank pages and long text passed",
  );
}
