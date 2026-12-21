import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import JSZip from "jszip";
import {
  Document,
  Paragraph,
  Packer,
  TextRun,
  InsertedTextRun,
  DeletedTextRun,
  Header,
  Footer,
} from "docx";

export async function writer21(p, dir, native) {
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const field = (t) => p.getByLabel(t, { exact: true });
  async function save(name, action) {
    const result = native ? null : p.waitForEvent("download");
    const dest = path.join(dir, name);
    await action();
    if (!native) await (await result).saveAs(dest);
    for (let n = 0; n < 100; n++) {
      if (fs.existsSync(dest) && fs.statSync(dest).size > 0)
        return JSZip.loadAsync(fs.readFileSync(dest));
      await delay(100);
    }
    throw Error("Missing " + name);
  }
  const file = path.join(dir, "Repeat.docx");
  const paragraph = () =>
    new Paragraph({
      children: [
        new TextRun("Copy "),
        new TextRun({ bold: true, text: "title" }),
      ],
    });
  fs.writeFileSync(
    file,
    await Packer.toBuffer(
      new Document({ sections: [{ children: [paragraph(), paragraph()] }] }),
    ),
  );
  await p.locator("main>input").setInputFiles(file);
  await p
    .locator(".page p")
    .nth(1)
    .evaluate((el) => {
      const node = document
        .createTreeWalker(el, NodeFilter.SHOW_TEXT)
        .nextNode();
      node.data = node.data.replace("Copy", "New");
      el.dispatchEvent(new InputEvent("input", { bubbles: true }));
    });
  await click("Word tools");
  await click("Revisions");
  const copy = await save("Copy Repeat.docx", () =>
    field("Preserve original DOCX").setInputFiles(file),
  );
  const body = await copy.file("word/document.xml").async("string");
  assert.match(body, /Copy .*title.*New .*title/s);
  assert.equal(body.match(/<w:b\s*\/>/g)?.length, 2);
  const review = path.join(dir, "History.docx");
  const meta = { author: "Rani", date: "2024-05-10T10:15:00Z" };
  fs.writeFileSync(
    review,
    await Packer.toBuffer(
      new Document({
        sections: [
          {
            headers: {
              default: new Header({
                children: [
                  new Paragraph({
                    children: [
                      new InsertedTextRun({
                        ...meta,
                        id: 55,
                        text: "Header accepted",
                      }),
                    ],
                  }),
                ],
              }),
            },
            footers: {
              default: new Footer({
                children: [
                  new Paragraph({
                    children: [
                      new DeletedTextRun({
                        ...meta,
                        id: 54,
                        text: "Footer restored",
                      }),
                    ],
                  }),
                ],
              }),
            },
            children: [
              new Paragraph({
                children: [
                  new InsertedTextRun({ ...meta, id: 31, text: "Added" }),
                  new DeletedTextRun({
                    ...meta,
                    id: 32,
                    text: "Restored",
                    bold: true,
                  }),
                  new InsertedTextRun({ ...meta, id: 33, text: "Pending" }),
                  new DeletedTextRun({ ...meta, id: 34, text: "Discarded" }),
                  new InsertedTextRun({ ...meta, id: 35, text: "Unwanted" }),
                ],
              }),
            ],
          },
        ],
      }),
    ),
  );
  const history = await JSZip.loadAsync(fs.readFileSync(review));
  const original = await history.file("word/document.xml").async("string");
  history.file(
    "word/document.xml",
    original.replace(
      "</w:p>",
      `</w:p>
  <w:p><w:pPr><w:jc w:val="right"/><w:pPrChange w:id="52" w:author="Rani"><w:pPr><w:jc w:val="left"/></w:pPr></w:pPrChange></w:pPr>
  <w:r><w:rPr><w:b/><w:rPrChange w:id="53" w:author="Rani"><w:rPr><w:i/></w:rPr></w:rPrChange></w:rPr><w:t>Format sample</w:t></w:r></w:p>`,
    ),
  );
  for (const name of ["footnote", "endnote"]) {
    const path = "word/" + name + "s.xml";
    const part = await history.file(path).async("string");
    const close = "</w:" + name + "s>";
    history.file(
      path,
      part.replace(
        close,
        `<w:${name} w:id="12"><w:p><w:ins w:id="87" w:author="Rani"><w:r><w:t>Note text</w:t></w:r></w:ins></w:p></w:${name}>` +
          close,
      ),
    );
  }
  fs.writeFileSync(review, await history.generateAsync({ type: "nodebuffer" }));
  await click("Original Word changes");
  await field("Inspect Word changes").setInputFiles(review);
  for (const [i, value] of [
    [1, "accept"],
    [2, "reject"],
    [4, "accept"],
    [5, "reject"],
    [6, "accept"],
    [7, "reject"],
    [8, "accept"],
    [9, "reject"],
    [10, "reject"],
    [11, "accept"],
  ])
    await field("Decision " + i).selectOption(value);
  const out = await save("Reviewed History.docx", () =>
    click("Save reviewed copy"),
  );
  const xml = await out.file("word/document.xml").async("string");
  assert.doesNotMatch(xml, /PrChange/);
  assert.match(xml, /w:jc w:val="right"/);
  assert.match(xml, /<w:i\s*\/><\/w:rPr><w:t>Format sample/);
  const hdr = await out.file("word/header1.xml").async("string"),
    ftr = await out.file("word/footer1.xml").async("string");
  assert.match(hdr, /Header accepted/);
  assert.doesNotMatch(hdr, /<w:ins /);
  assert.match(ftr, /Footer restored/);
  assert.doesNotMatch(ftr, /<w:del/);
  assert.equal(
    await out.file("word/styles.xml").async("string"),
    await history.file("word/styles.xml").async("string"),
  );
  assert.match(
    await out.file("word/endnotes.xml").async("string"),
    /Note text/,
  );
  assert.doesNotMatch(
    await out.file("word/endnotes.xml").async("string"),
    /<w:ins /,
  );
  assert.doesNotMatch(
    await out.file("word/footnotes.xml").async("string"),
    /Note text/,
  );
  console.log("Formatting, headers, footers and note revisions passed");
  assert.doesNotMatch(xml, /Discarded|Unwanted|<w:del/);
  assert.match(xml, /Added.*Restored.*<w:ins .*Pending/s);
  assert.equal(xml.match(/<w:ins /g).length, 1);
  for (const s of [meta.author, meta.date, 'w:id="33"'])
    assert.ok(xml.includes(s));
  await click("Word tools");
  await click("Book layout");
  await click("Linked text frames (0)");
  await click("Add frame");
  await field("Page of frame 1").fill("2");
  await field("Height of frame 1").fill("10");
  const story = "An introduction to editing and design. ".repeat(5) + "📚";
  await field("Frame story").fill(story);
  await p
    .getByText(/Story overflow/)
    .first()
    .waitFor();
  assert.ok(await p.getByText("Export book PDF", { exact: true }).isDisabled());
  await click("Add frame");
  await p.waitForFunction(
    () =>
      document.querySelectorAll(".storyFrame").length === 2 &&
      !document.querySelector(".book .primary").disabled,
  );
  const chunks = await p.locator(".storyFrame").allTextContents();
  assert.ok(chunks.every(Boolean));
  assert.equal(chunks.join(""), story);
  assert.equal(await p.locator(".leaf").count(), 3);
  await click("← Editor");
  await p.getByTitle("Home", { exact: true }).click();
  console.log(
    "Repeated Word paragraphs, native revision decisions and linked frames passed",
  );
}
