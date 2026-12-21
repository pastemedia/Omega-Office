import { layoutImport } from "./layoutImport.mjs";
import { capture } from "./capture.mjs";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import {
  Document,
  Paragraph,
  Packer,
  MultiplePagesType,
  TextRun,
  PageBreak,
  ColumnBreak,
  Column,
} from "docx";
import Excel from "exceljs";
import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";

export async function coverage39(p, dir, native) {
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const label = (t) => p.getByLabel(t, { exact: true });
  const home = () => p.getByTitle("Home", { exact: true }).click();
  const load = (file) => p.locator("main>input").setInputFiles(file);
  const save = async (name, ext) => {
    await click("Export");
    const file = path.join(dir, name + "." + ext);
    const dl = native ? null : p.waitForEvent("download");
    await click(ext.toUpperCase());
    if (dl) await (await dl).saveAs(file);
    for (let i = 0; i < 150 && !fs.existsSync(file); i++) await delay(100);
    if(ext==="png")return fs.readFileSync(file);
    return JSZip.loadAsync(fs.readFileSync(file));
  };
  // Use independent files distributed with Mammoth, outside Omega's own exporter.
  for (const name of [
    "single-paragraph",
    "simple-list",
    "tables",
    "underline",
    "strikethrough",
    "tiny-picture",
    "footnotes",
    "comments",
  ]) {
    const file = path.resolve(
      "node_modules/mammoth/test/test-data",
      name + ".docx",
    );
    await load(file);
    await p.waitForFunction(
      (n) => document.querySelector('[aria-label="Project name"]')?.value === n,
      name,
    );
    const page = p.locator(".manuscriptStage .page");
    await page.waitFor();
    if (name === "tiny-picture") await page.locator("img").first().waitFor();
    else assert.ok((await page.innerText()).trim().length, name);
    if (name === "tables") await page.locator("table").first().waitFor();
    await home();
  }
  console.log("Eight third-party DOCX import fixtures passed");
  const book = new Document({
    multiplePages: { type: MultiplePagesType.MIRROR_MARGINS },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: {
              left: 1440,
              right: 720,
              top: 1440,
              bottom: 1080,
              gutter: 360,
              header: 550,
              footer: 620,
            },
          },
        },
        children: [
          new Paragraph("Start"),
          new Paragraph({ text: "Section one", pageBreakBefore: true }),
        ],
      },
      {
        properties: {
          page: {
            size: { width: 12240, height: 15840 },
            margin: {
              top: 900,
              left: 720,
              right: 1080,
              bottom: 1200,
              gutter: 300,
            },
          },
        },
        children: [
          new Paragraph("Section two"),
          new Paragraph({ text: "Final page", pageBreakBefore: true }),
        ],
      },
    ],
  });
  const file = path.join(dir, "Mixed.docx");
  fs.writeFileSync(file, await Packer.toBuffer(book));
  await load(file);
  const marker = p.locator(".page hr[data-section]").first();
  await marker.waitFor();
  assert.equal(await marker.getAttribute("data-twipsright"), "1080");
  assert.equal(await marker.getAttribute("data-twipsgutter"), "300");
  const body = p.locator(".manuscriptStage .page");
  assert.equal(await body.evaluate((el) => el.style.paddingLeft), "120px");
  await p.locator(".wrNav nav").getByText("Layout", { exact: true }).click();
  await p
    .locator(".wrStrip")
    .getByRole("button", { name: "Margins", exact: true })
    .click();
  assert.ok(await label("Mirror margins").isChecked());
  assert.equal(await label("Binding gutter (mm)").inputValue(), "6.35");
  const bytes = native
    ? new Uint8Array(
        await p.evaluate(async () =>
          Array.from(await window.office.printBytes()),
        ),
      )
    : await p.pdf({ preferCSSPageSize: true });
  const pages = (await PDFDocument.load(bytes)).getPages();
  assert.equal(pages.length, 4);
  assert.ok(Math.abs(pages[0].getWidth() - 595) < 2);
  assert.ok(Math.abs(pages[1].getWidth() - 595) < 2);
  assert.ok(Math.abs(pages[2].getWidth() - 612) < 2);
  assert.ok(Math.abs(pages[3].getWidth() - 612) < 2);
  await label("Project name").fill("MixedExport");
  p.once("dialog", (d) => d.accept());
  const saved = await save("MixedExport", "docx");
  const xml = await saved.file("word/document.xml").async("string");
  assert.match(
    await saved.file("word/settings.xml").async("string"),
    /<w:mirrorMargins/,
  );
  const first = xml.match(/<w:pgMar [^>]+/g)[0];
  for (const attr of [
    'w:gutter="360"',
    'w:header="550"',
    'w:footer="620"',
    'w:left="1440"',
  ])
    assert.ok(first.includes(attr), first);
  assert.equal((xml.match(/<w:pageBreakBefore/g) || []).length, 2);
  const margin = xml.match(/<w:pgMar [^>]+/g).at(-1);
  for (const [key, val] of Object.entries({
    top: 900,
    left: 720,
    right: 1080,
    bottom: 1200,
    gutter: 300,
  }))
    assert.ok(margin.includes("w:" + key + '="' + val + '"'));
  console.log(
    "Mixed A4 and Letter PDF pages and asymmetric DOCX section margins passed",
  );
  await label("Mirror margins").uncheck();
  await label("Gutter at top").check();
  assert.equal(await body.evaluate((el) => el.style.paddingTop), "120px");
  assert.equal(await body.evaluate((el) => el.style.paddingLeft), "96px");
  await label("Project name").fill("TopGutter");
  p.once("dialog", (d) => d.accept());
  const top = await save("TopGutter", "docx");
  const settings = await top.file("word/settings.xml").async("string");
  assert.match(settings, /<w:gutterAtTop/);
  assert.doesNotMatch(settings, /<w:mirrorMargins/);
  await home();
  await load(path.join(dir, "TopGutter.docx"));
  await marker.waitFor();
  assert.equal(await body.evaluate((el) => el.style.paddingTop), "120px");
  console.log(
    "Four-page DOCX breaks, mirrored margins and side and top gutters passed",
  );
  await home();
  const columnsFile = path.join(dir, "Columns.docx");
  const sections = [2, 3].map((count) => ({
    properties: {
      column: {
        count,
        space: count === 2 ? 720 : 360,
        equalWidth: true,
        separate: count === 2,
      },
      page: {
        size:
          count === 2
            ? { width: 11906, height: 16838 }
            : { width: 12240, height: 15840 },
      },
    },
    children: Array.from(
      { length: count * 2 },
      (_, i) =>
        new Paragraph({
          pageBreakBefore: i === count && count === 2,
          children: [
            ...(i % count
              ? [new ColumnBreak()]
              : i === count && count === 3
                ? [new PageBreak()]
                : []),
            new TextRun("Column " + (i + 1)),
          ],
        }),
    ),
  }));
  fs.writeFileSync(
    columnsFile,
    await Packer.toBuffer(new Document({ sections })),
  );
  const checkColumns = async (file) => {
    await load(file);
    await marker.waitFor();
    assert.equal(await body.locator("hr[data-column-break]").count(), 6);
    assert.equal(await body.locator("hr[data-break]").count(), 1);
    assert.equal(await marker.getAttribute("data-colgap"), "360");
    assert.equal(await marker.getAttribute("data-colsep"), "false");
    assert.deepEqual(
      await body.evaluate((el) => [
        el.style.columnCount,
        el.style.columnGap,
        el.style.columnRuleStyle,
      ]),
      ["2", "48px", "solid"],
    );
    const bytes = native
      ? new Uint8Array(
          await p.evaluate(async () =>
            Array.from(await window.office.printBytes()),
          ),
        )
      : await p.pdf({ preferCSSPageSize: true });
    const pages = (await PDFDocument.load(bytes)).getPages();
    assert.equal(pages.length, 4);
    for (const [i, page] of pages.entries())
      assert.ok(Math.abs(page.getWidth() - (i < 2 ? 595 : 612)) < 2);
    assert.equal(await p.locator(".printManuscript").count(), 0);
  };
  await checkColumns(columnsFile);
  await label("Project name").fill("ColumnsExport");
  p.once("dialog", (d) => d.accept());
  const columnExport = await save("ColumnsExport", "docx");
  const columnXml = await columnExport
    .file("word/document.xml")
    .async("string");
  assert.equal((columnXml.match(/<w:br w:type="column"/g) || []).length, 6);
  for (const [i, cols] of columnXml.match(/<w:cols [^>]+/g).entries()) {
    assert.ok(cols.includes('w:space="' + (i === 0 ? 720 : 360) + '"'));
    assert.ok(cols.includes('w:num="' + (i === 0 ? 2 : 3) + '"'));
  }
  await home();
  await checkColumns(path.join(dir, "ColumnsExport.docx"));
  await home();
  console.log(
    "Two and three columns, separators, spacing and four physical PDF pages survived DOCX round trip",
  );
  const asymmetric = path.join(dir, "Unequal.docx");
  const tracks = [
    [
      [3000, 720],
      [5786, 0],
    ],
    [
      [2200, 240],
      [4200, 480],
      [2720, 0],
    ],
  ];
  const unequal = sections.map((section, i) => ({
    ...section,
    properties: {
      page: {
        ...section.properties.page,
        margin: { left: 1200, right: 1200, top: 1200, bottom: 1200 },
      },
      column: {
        ...section.properties.column,
        equalWidth: false,
        children: tracks[i].map(
          ([width, space]) => new Column({ width, space }),
        ),
      },
    },
  }));
  fs.writeFileSync(
    asymmetric,
    await Packer.toBuffer(new Document({ sections: unequal })),
  );
  await checkColumns(asymmetric);
  const firstWidth = label("Column 1 width (pt)");
  assert.equal(await firstWidth.inputValue(), "150");
  await firstWidth.fill("160");
  assert.equal(await label("Column 2 width (pt)").inputValue(), "279.3");
  await label("Gap after 1 (pt)").fill("26");
  assert.equal(await label("Column 2 width (pt)").inputValue(), "289.3");
  await label("Project name").fill("UnequalExport");
  p.once("dialog", (d) => d.accept());
  const doc = await save("UnequalExport", "docx");
  const savedXml = await doc.file("word/document.xml").async("string");
  assert.deepEqual(
    Array.from(
      savedXml.matchAll(/<w:col w:w="(\d+)" w:space="(\d+)"/g),
      (m) => [+m[1], +m[2]],
    ),
    [[3200, 520], [5786, 0], ...tracks[1]],
  );
  await home();
  await checkColumns(path.join(dir, "UnequalExport.docx"));
  assert.equal(await firstWidth.inputValue(), "160");
  assert.equal(await label("Gap after 1 (pt)").inputValue(), "26");
  const printed = await p.evaluate(() => {
    window.dispatchEvent(new Event("beforeprint"));
    try {
      return Array.from(
        document.querySelectorAll(".printManuscript>section"),
        (el) => el.style.gridTemplateColumns,
      );
    } finally {
      window.dispatchEvent(new Event("afterprint"));
    }
  });
  assert.deepEqual(printed, [
    "3200fr 26pt 5786fr",
    "3200fr 26pt 5786fr",
    "2200fr 12pt 4200fr 24pt 2720fr",
    "2200fr 12pt 4200fr 24pt 2720fr",
  ]);
  await home();
  console.log(
    "Unequal DOCX column widths, adjacent resizing, independent gaps and printed grids passed",
  );
  const flowFile = path.join(dir, "Flow.docx");
  const sequence = Array.from(
    { length: 1200 },
    (_, i) => "item" + String(i).padStart(4, "0"),
  ).join(" ");
  fs.writeFileSync(
    flowFile,
    await Packer.toBuffer(
      new Document({
        sections: unequal.map(({ properties }, i) => ({
          properties,
          children: [
            new Paragraph({
              children: [
                new TextRun({
                  text: sequence,
                  bold: i === 0,
                  italics: i === 1,
                }),
              ],
            }),
          ],
        })),
      }),
    ),
  );
  await load(flowFile);
  await marker.waitFor();
  const flow = await p.evaluate(() => {
    const original = document.querySelector(".manuscriptStage .page");
    const html = original.innerHTML;
    window.dispatchEvent(new Event("beforeprint"));
    try {
      return {
        unchanged: original.innerHTML === html,
        pages: Array.from(
          document.querySelectorAll(".printManuscript>section"),
          (el) => ({
            grid: el.style.gridTemplateColumns,
            text: el.textContent,
            filled: Array.from(el.children)
              .filter((_, i) => i % 2 === 0)
              .map((c) => c.textContent.length),
          }),
        ),
      };
    } finally {
      window.dispatchEvent(new Event("afterprint"));
    }
  });
  assert.ok(flow.unchanged);
  for (const grid of ["3000fr 36pt 5786fr", printed[2]]) {
    const group = flow.pages.filter((pg) => pg.grid === grid);
    assert.ok(
      group.length >= 2,
      JSON.stringify(flow.pages.map((pg) => [pg.grid, pg.filled])),
    );
    assert.ok(group[0].filled.every((n) => n > 0));
    assert.equal(group.map((pg) => pg.text).join(""), sequence);
  }
  const autoPdf = native
    ? new Uint8Array(
        await p.evaluate(async () =>
          Array.from(await window.office.printBytes()),
        ),
      )
    : await p.pdf({ preferCSSPageSize: true });
  assert.equal(
    (await PDFDocument.load(autoPdf)).getPageCount(),
    flow.pages.length,
  );
  await home();
  console.log(
    "Automatic flow through unequal columns preserved 2400 words across",
    flow.pages.length,
    "PDF pages",
  );
  const sample = path.join(dir, "Proofing.txt");
  fs.writeFileSync(sample, "Bonjour français España qzxjkk");
  await load(sample);
  await p.locator(".page").waitFor();
  await click("Review");
  for (const [code, language] of [
    ["es", "Spanish"],
    ["fr", "French"],
  ]) {
    await p.getByLabel("Proofing language").selectOption(code);
    await click("Check " + language + " spelling");
    await p
      .locator("b")
      .filter({ hasText: "qzxjkk" })
      .first()
      .waitFor({ timeout: 35000 });
  }
  console.log("Offline Spanish and French dictionaries loaded");
  await home();
  const orders = new Excel.Workbook();
  orders.addWorksheet("Rows").addRows([
    ["Name", "Amount"],
    ["North Area", 3],
    [null, 7],
    ["West Area", 2],
  ]);
  const input = path.join(dir, "SalesQuery.xlsx");
  await orders.xlsx.writeFile(input);
  await load(input);
  await p.locator(".sheetTabs").getByText("Rows", { exact: true }).waitFor();
  await click("Data");
  await label("Range").fill("A1:B4");
  await click("Transform data");
  for (const op of ["Fill up", "Clean text", "Word initials"]) {
    await label("Operation").selectOption(op);
    await click("Add step");
  }
  await click("Load to new sheet");
  await p.locator(".sheetTabs").getByText("Query 1").waitFor();
  assert.equal(await label("A3").inputValue(), "WA");
  await click("Pivot table");
  await label("Last row").fill("4");
  await p
    .locator(".pivot")
    .getByLabel("Calculate")
    .selectOption("% of column total");
  await click("Create pivot");
  await p.locator(".sheetTabs").getByText("Pivot 1").waitFor();
  assert.equal(await label("B2").inputValue(), "25.00%");
  assert.equal(await label("B3").inputValue(), "75.00%");
  console.log("Fill up, text operations and pivot column percentages passed");
  await home();
  await layoutImport(p,dir,load,save);
  const slidesPdf = native
    ? new Uint8Array(await p.evaluate(async () => Array.from(await window.office.printBytes())))
    : await p.pdf({ preferCSSPageSize: true });
  const printedSlides = (await PDFDocument.load(slidesPdf)).getPages();
  assert.equal(printedSlides.length, 3);
  for (const page of printedSlides) {
    assert.ok(Math.abs(page.getWidth()-612)<2);
    assert.ok(Math.abs(page.getHeight()-792)<2);
  }
  console.log("Three custom Letter slide PDF pages passed");
  await home();
  await click("Templates");
  await p
    .locator(".card")
    .filter({ hasText: "Quarterly review" })
    .first()
    .click();
  await label("Transition").selectOption("Split");
  await label("Advance after seconds").fill("8");
  await p
    .locator(".prNav nav")
    .getByText("Transitions", { exact: true })
    .click();
  await label("Duration seconds").fill("1.7");
  await label("Effect options").selectOption("horz-in");
  await label("On mouse click").uncheck();
  await label("Transition sound").selectOption("Chime");
  await label("Loop sound").check();
  await click("Apply timing and transition to all");
  await p.locator(".prNav nav").getByText("Home", { exact: true }).click();
  await p.locator(".slides .item").first().click();
  const ribbonTab = (name) =>
    p.locator(".prNav nav").getByText(name, { exact: true }).click();
  const ribbonTool = (name) =>
    p.locator(".prBand").getByTitle(name, { exact: true }).click();
  await label("Slide font").selectOption("Georgia");
  for (const name of ["Italic", "Underline", "Text center"])
    await ribbonTool(name);
  await p.getByTitle("Align center", { exact: true }).click();
  await click("Bring to front");
  await ribbonTab("Animations");
  await ribbonTool("Animation pane");
  await p.locator(".prTimeline button").first().click();
  await label("Click group").selectOption("1");
  for (const name of [
    "Wipe up",
    "Wipe left",
    "Wipe down",
    "Split",
    "Split vertical",
    "Box",
    "Diamond",
    "Shape",
  ]) {
    await ribbonTool(name);
    assert.equal(await label("Entrance").inputValue(), name);
  }
  await label("After entrance").selectOption("Arc path");
  await label("Move X (px)").fill("96");
  const objects = p.locator(".slides .item");
  const trigger = label("Animation start");
  await trigger.selectOption("On Click");
  await label("Animation duration seconds").fill("0.6");
  await label("Hold (s)").fill("0.2");
  await label("Effect length (s)").fill("0.5");
  await objects.nth(1).click();
  await ribbonTool("Fade");
  await trigger.selectOption("After Previous");
  await label("Animation delay seconds").fill("0.3");
  assert.equal(await label("Click group").inputValue(), "1");
  await objects.nth(2).click();
  await trigger.selectOption("With Previous");
  await label("Animation delay seconds").fill("0.4");
  await objects.first().click();
  await label("Animation duration seconds").fill("0.8");
  await p
    .locator(".prTimeline")
    .getByText("Click 1", { exact: true })
    .waitFor();
  await ribbonTool("Preview");
  const moving = p.locator(".present .item").first();
  await moving.waitFor({ state: "attached" });
  assert.equal(await moving.isVisible(), false);
  await p.keyboard.press("ArrowRight");
  await moving.waitFor();
  const delays = await p
    .locator(".present .item")
    .evaluateAll((els) => els.slice(0, 3).map((el) => el.style.animationDelay));
  assert.deepEqual(delays, ["0s", "1.8s", "2.2s"]);
  if (
    !(await p.evaluate(
      () => matchMedia("(prefers-reduced-motion: reduce)").matches,
    ))
  ) {
    const frames = await moving.evaluate((el) =>
      el
        .getAnimations()
        .map((a) => a.effect.getKeyframes())
        .find((f) => f.length === 25),
    );
    assert.equal(frames.length, 25);
    assert.equal(
      await moving.evaluate((el) => getComputedStyle(el).animationName),
      "ellipseEntrance",
    );
    assert.match(frames.at(-1).translate, /10cqw/);
  }
  await p.keyboard.press("Escape");
  await ribbonTab("View");
  await ribbonTool("Slide sorter");
  await p.locator(".prSorter .rail button").first().click();
  await ribbonTab("Home");
  await p.getByText("Slide master", { exact: true }).click();
  await label("Footer font").selectOption("Georgia");
  await p.getByLabel("Deck footer").fill("Internal briefing");
  await p.getByLabel("Start numbering at").fill("7");
  await p.getByLabel("Slide numbers", { exact: true }).check();
  await p.getByLabel("Hide footer and number on first slide").check();
  await p.locator(".prStudio .rail button").nth(3).click();
  await ribbonTab("Transitions");
  await p.locator(".prStudio .rail button").nth(1).click();
  await label("Transition sound").selectOption("Stop");
  await p.locator(".prStudio .rail button").nth(2).click();
  await label("Transition").selectOption("Move");
  await p.locator(".prStudio .rail button").nth(3).click();
  await label("Transition").selectOption("Box");
  await ribbonTab("Transitions");
  await label("Effect options").selectOption("in");
  await p.locator(".prStudio .rail button").first().click();
  await label("Project name").fill("Timing");
  const deck = await save("Timing", "pptx");
  for (let i = 1; i <= 4; i++) {
    const xml = await deck
      .file("ppt/slides/slide" + i + ".xml")
      .async("string");
    if (i === 1) {
      assert.doesNotMatch(xml, /Internal briefing/);
      assert.match(xml, /<p:timing>/);
      assert.match(xml, /<p:animMotion [^>]*path="M 0 0 C [^"]+ 0.1 0 E"/);
      assert.match(xml, /nodeType="clickEffect"/);
    } else {
      assert.match(xml, /Internal briefing/);
      assert.ok(xml.includes("<a:t>" + (6 + i) + "</a:t>"));
    }
    assert.match(xml, /advTm="8000"/);
    assert.match(xml, /advClick="0"/);
    assert.match(xml, /p14:dur="1700"/);
    if (i === 4) {
      assert.doesNotMatch(xml, /<p:box/);
      assert.match(xml, /<p:zoom dir="in"/);
      assert.match(xml, /omega:effect="Box"/);
    } else if (i === 3) {
      assert.match(xml, /omega:effect="Move"/);
      assert.match(xml, /<p:fade/);
    } else assert.match(xml, /<p:split orient="horz" dir="in"/);
    if (i === 2) assert.match(xml, /<p:endSnd/);
    else {
      assert.match(
        xml,
        /<p:stSnd loop="1"><p:snd r:embed="rIdOmegaTransition"/,
      );
      const rel = await deck
        .file("ppt/slides/_rels/slide" + i + ".xml.rels")
        .async("string");
      assert.ok(rel.includes('Target="../media/omega-transition-1.wav"'));
    }
  }
  assert.equal(
    Object.keys(deck.files).filter((f) => f.endsWith(".wav")).length,
    1,
  );
  const wave = await deck
    .file("ppt/media/omega-transition-1.wav")
    .async("nodebuffer");
  assert.equal(wave.toString("ascii", 36, 40), "data");
  await home();
  await load(path.join(dir, "Timing.pptx"));
  await label("Advance after seconds").waitFor();
  assert.equal(await label("Advance after seconds").inputValue(), "8");
  assert.equal(await label("Transition").inputValue(), "Split");
  assert.equal(await label("Transition seconds").inputValue(), "1.7");
  await ribbonTab("Transitions");
  await p.locator(".prStudio .rail button").nth(3).click();
  assert.equal(await label("Transition").inputValue(), "Box");
  assert.equal(await label("Transition sound").inputValue(), "Chime");
  assert.ok(await label("Loop sound").isChecked());
  await p.locator(".prStudio .rail button").nth(2).click();
  assert.equal(await label("Transition").inputValue(), "Move");
  await p.locator(".prStudio .rail button").nth(3).click();
  assert.equal(await label("Effect options").inputValue(), "in");
  await p.locator(".prStudio .rail button").first().click();
  assert.equal(await label("Effect options").inputValue(), "horz-in");
  assert.equal(await label("On mouse click").isChecked(), false);
  await ribbonTool("Preview");
  await p.waitForFunction(() => {
    const a = document.querySelector(".present audio");
    return a?.loop && !a.paused && a.currentTime > 0;
  });
  const stage = p.locator(".present .slide");
  await stage.click({ force: true });
  await p.locator(".present .item").first().waitFor();
  await stage.click({ force: true });
  assert.equal(
    await p.locator(".prStudio .rail button.chosen small").first().innerText(),
    "1",
  );
  await p.keyboard.press("ArrowRight");
  await p.waitForFunction(
    () => !document.querySelector(".present audio")?.hasAttribute("src"),
  );
  console.log("PPTX transition audio, looping, stop action and Move passed");
  await p.keyboard.press("Escape");
  await ribbonTab("Home");
  assert.equal(
    await p.locator(".prStudio .rail button.chosen small").first().innerText(),
    "2",
  );
  await p.locator(".prStudio .rail button").first().click();
  console.log("PPTX duration, click settings and keyboard navigation passed");
  await p.locator(".slides .item").first().click();
  assert.equal(await label("Click group").inputValue(), "1");
  assert.equal(await label("Entrance").inputValue(), "Shape");
  assert.equal(await label("After entrance").inputValue(), "Arc path");
  assert.equal(await label("Move X (px)").inputValue(), "96");
  console.log(
    "Native PPTX click group, entrance and motion path survived reimport",
  );
  await ribbonTab("Animations");
  assert.equal(await trigger.inputValue(), "On Click");
  for (const [i, mode, delay] of [
    [1, "After Previous", "0.3"],
    [2, "With Previous", "0.4"],
  ]) {
    await objects.nth(i).click();
    assert.equal(await label("Click group").inputValue(), "1");
    assert.equal(await trigger.inputValue(), mode);
    assert.equal(await label("Delay (s)").inputValue(), delay);
  }
  await objects.first().click();
  await label("Animation duration seconds").fill("1.8");
  await ribbonTool("Preview");
  await p.keyboard.press("ArrowRight");
  await moving.waitFor();
  assert.deepEqual(
    await p
      .locator(".present .item")
      .evaluateAll((els) =>
        els.slice(0, 3).map((el) => el.style.animationDelay),
      ),
    ["0s", "2.8s", "3.2s"],
  );
  await p.keyboard.press("Escape");
  console.log("PPTX linked starts restored and recalculated after reopening");
  const part = "ppt/slides/slide1.xml";
  const original = await deck.file(part).async("string");
  assert.match(original, /oo:link .*mode="After Previous" offset="300"/);
  for (const [name, xml, expected] of [
    ["Changed", original.replace('delay="1800"', 'delay="2700"'), "2.7"],
    [
      "Stripped",
      original.replace(
        /<p:extLst><p:ext uri="urn:omegaoffice:slides:animation-starts:1">.*?<\/p:extLst>/,
        "",
      ),
      "1.8",
    ],
    [
      "Reordered",
      original.replace(
        /previous="\d+" mode="After Previous"/,
        'previous="999" mode="After Previous"',
      ),
      "1.8",
    ],
    ["Invalid", original.replace('offset="300"', 'offset="-300"'), "1.8"],
  ]) {
    assert.notEqual(xml, original);
    deck.file(part, xml);
    const file = path.join(dir, name + ".pptx");
    fs.writeFileSync(file, await deck.generateAsync({ type: "nodebuffer" }));
    await home();
    await load(file);
    await objects.nth(1).click();
    await ribbonTab("Animations");
    assert.equal(await trigger.inputValue(), "Manual");
    assert.equal(await label("Delay (s)").inputValue(), expected);
    await objects.nth(2).click();
    if (name === "Changed") {
      assert.equal(await trigger.inputValue(), "Manual");
      assert.equal(await label("Delay (s)").inputValue(), "2.2");
    }
  }
  console.log(
    "Changed, removed and invalid timing extensions respected native PPTX delays",
  );
  const formatted = p.locator(".slides .item").last();
  assert.deepEqual(
    await formatted.evaluate((el) => {
      const s = getComputedStyle(el);
      return [s.fontFamily, s.fontStyle, s.textDecorationLine, s.textAlign];
    }),
    ["Georgia", "italic", "underline", "center"],
  );
  console.log("Ribbon formatting survives slide sorting and PPTX round trip");
  console.log(
    "Slide alignment, layer controls and timed PPTX transitions passed",
  );
  await capture(p);
}
