import {photoWorkflow} from "./photoWorkflow.mjs";
import { chartGallery } from "./chartGallery.mjs";
import { sheetHistory } from "./sheetHistory.mjs";
import {catalogReport} from "./catalogReport.mjs";
import {snapshotReport} from "./snapshotReport.mjs";
import {rankOrders} from "./rankOrders.mjs";
import { pairReport } from "./pairReport.mjs";
import {pressSummary} from "./pressSummary.mjs";
import { proofing } from "./proofing.mjs";
import { pivotDashboard } from "./pivotDashboard.mjs";
import { sampleBook } from "./sampleBook.mjs";
import { libraryBackup } from "./libraryBackup.mjs";
import { morphSlides } from "./morphSlides.mjs";
import { filterReport } from "./filterReport.mjs";
import { groupLevels } from "./groupLevels.mjs";
import { groupReport } from "./groupReport.mjs";
import { parityPages } from "./parityPages.mjs";
import { sectionCounts } from "./sectionCounts.mjs";
import { chapterOpenings } from "./chapterOpenings.mjs";
import { pivotReport } from "./pivotReport.mjs";
import { facingPages } from "./facingPages.mjs";
import { cashReport } from "./cashReport.mjs";
import { trimOrders } from "./trimOrders.mjs";
import { modernTransitions } from "./modernTransitions.mjs";
import { stockReport } from "./stockReport.mjs";
import { spillOrders } from "./spillOrders.mjs";
import { splitOrders } from "./splitOrders.mjs";
import { keptRows } from "./keptRows.mjs";
import { optionalPricing } from "./optionalPricing.mjs";
import { functionScope } from "./functionScope.mjs";
import { namedFunctions } from "./namedFunctions.mjs";
import { localWorkbook } from "./localWorkbook.mjs";
import { rehearsal } from "./rehearsal.mjs";
import {templateGallery} from "./templates.mjs";
import { folios } from "./folios.mjs";
import { exitTiming } from "./exitTiming.mjs";
import { paragraphFlow } from "./paragraphFlow.mjs";
import { illustratedFlow } from "./illustratedFlow.mjs";
import { reportPackage } from "./reportPackage.mjs";
import { pages as checkPages } from "./pages.mjs";
import { coverage39 } from "./coverage39.mjs";
import { writer32 } from "./writer32.mjs";
import { sheets27 } from "./sheets27.mjs";
import { writer25 } from "./writer25.mjs";
import { writer24 } from "./writer24.mjs";
import { writer22 } from "./writer22.mjs";
import { writer21 } from "./writer21.mjs";
import { writerTools } from "./writer20.mjs";
import { strict as assert } from "node:assert";
import path from "node:path";
import fs from "node:fs";
import { PDFDocument } from "pdf-lib";
import { fixture } from "./moduleFixture.mjs";
import Excel from "exceljs";
import {
  Document,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  FootnoteReferenceRun,
  TextRun,
} from "docx";
export async function scenarios(p, dir, native = false) {
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const label = (t) => p.getByLabel(t, { exact: true });
  const load = async (name) =>
    p.locator("main>input").setInputFiles(path.join(dir, name));
  const shot = (name) => p.screenshot({ path: path.join(dir, name + ".png") });
  const home = () => p.getByTitle("Home", { exact: true }).click();
  await checkPages(p, dir, native);
  await templateGallery(p, dir, native);
  await libraryBackup(p,dir,native);
  await proofing(p,dir,native);
  await rankOrders(p,dir,native);
  await pressSummary(p, dir, native);
  await rehearsal(p, dir, native);
  await localWorkbook(p, dir, native);
  await namedFunctions(p, dir, native);
  await functionScope(p, dir, native);
  await optionalPricing(p, dir, native);
  await splitOrders(p, dir, native);
  await spillOrders(p, dir, native);
  await sampleBook(p, dir, native);
  await trimOrders(p, dir, native);
  await groupReport(p,dir,native);
  await groupLevels(p,dir,native);
  await exitTiming(p, dir, native);
  await reportPackage(p, dir, native);
  await stockReport(p,dir,native);
  await cashReport(p,dir,native);
  await sheetHistory(p,dir);
  await chartGallery(p,dir);
  await photoWorkflow(p,dir,native);
  await catalogReport(p,dir,native);
  await snapshotReport(p,dir,native);
  await pairReport(p, dir, native);
  await filterReport(p,dir,native);
  await pivotDashboard(p, dir, native);
  await pivotReport(p,dir,native);
  await modernTransitions(p,dir,native);
  await morphSlides(p,dir,native);
  await sheets27(p, dir, native);
  await writer32(p, dir, native);
  await writer25(p, dir, native);
  await keptRows(p, dir, native);
  await illustratedFlow(p, dir, native);
  await writer24(p, dir, native);
  await writer22(p, dir, native);
  await paragraphFlow(p, dir, native);
  await folios(p, dir, native);
  await facingPages(p, dir, native);
  await chapterOpenings(p,dir,native);
  await parityPages(p,dir,native);
  await sectionCounts(p,dir,native);
  await writer21(p, dir, native);
  await writerTools(p, dir, native);
  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph("Introduction"),
          new Paragraph("Landscape content"),
        ],
      },
    ],
  });
  fs.writeFileSync(path.join(dir, "Pages.docx"), await Packer.toBuffer(doc));
  await load("Pages.docx");
  await p.locator(".page p").first().click();
  await click("Word tools");
  await click("Sections");
  await label("Landscape").check();
  await label("Section start number").fill("9");
  await label("Section numbering").selectOption("upperRoman");
  await label("Section header").fill("Section two");
  await click("Insert section break");
  await p.locator(".page hr[data-section]").waitFor();
  const bytes = native
    ? new Uint8Array(
        await p.evaluate(async () =>
          Array.from(await window.office.printBytes()),
        ),
      )
    : await p.pdf({ preferCSSPageSize: true, printBackground: true });
  fs.writeFileSync(path.join(dir, "Sections.pdf"), bytes);
  const pages = (await PDFDocument.load(bytes)).getPages();
  assert.equal(pages.length, 2);
  assert.ok(pages[0].getWidth() < pages[0].getHeight());
  assert.ok(pages[1].getWidth() > pages[1].getHeight());
  await click("Book layout");
  await p.locator(".leaf").nth(1).waitFor();
  assert.equal(await p.locator(".leaf .folio").nth(1).textContent(), "IX");
  assert.equal(
    await p.locator(".leaf .running").nth(1).textContent(),
    "Section two",
  );
  await label("Linked columns").selectOption("2");
  await label("Master name").fill("Journal");
  await click("Save master");
  await label("Linked columns").selectOption("1");
  await click("Apply Journal");
  assert.equal(await label("Linked columns").inputValue(), "2");
  await click("Edit pages");
  const block = p.locator(".typeset [contenteditable]").first();
  await block.fill("Revised introduction");
  await p
    .locator(".typeset")
    .getByText("Revised introduction", { exact: true })
    .waitFor();
  await click("Finish editing");
  await click("← Editor");
  assert.equal(
    await p.locator(".page p").first().textContent(),
    "Revised introduction",
  );
  if (!native) {
    const download = p.waitForEvent("download");
    await click("Export");
    await click("DOCX");
    const saved = path.join(dir, "Numbered.docx");
    await (await download).saveAs(saved);
    const zip = await (
      await import("jszip")
    ).default.loadAsync(fs.readFileSync(saved));
    const xml = await zip.file("word/document.xml").async("string");
    assert.match(xml, /w:start="9"/);
    assert.match(xml, /w:fmt="upperRoman"/);
  }
  console.log(
    "In-page text editing, linked columns and Roman section restart passed",
  );
  await home();
  const rows = Array.from(
    { length: 91 },
    (_, i) =>
      new TableRow({
        tableHeader: i === 0,
        children: [
          ...(i === 0 || i % 3 === 1
            ? [
                new TableCell({
                  rowSpan: i ? 3 : 1,
                  children: [new Paragraph("")],
                }),
              ]
            : []),
          new TableCell({
            children: [new Paragraph(i ? "Item " + i : "Product list")],
          }),
        ],
      }),
  );
  const passage = "Pagination across pages preserves each word. ".repeat(130);
  const longDoc = new Document({
    footnotes: {
      1: { children: [new Paragraph("Keep this note with its marker.")] },
    },
    sections: [
      {
        properties: {
          page: { pageNumbers: { start: 4, formatType: "lowerRoman" } },
        },
        children: [
          new Table({ rows }),
          new Paragraph({
            children: [
              new TextRun(passage.slice(0, 2700)),
              new FootnoteReferenceRun(1),
              new TextRun(passage.slice(2700)),
            ],
            widowControl: true,
          }),
          ...Array.from(
            { length: 90 },
            (_, i) =>
              new Paragraph({
                text: "Group " + Math.floor(i / 3) + " part " + (i % 3),
                keepNext: i % 3 !== 2,
              }),
          ),
        ],
      },
    ],
  });
  fs.writeFileSync(
    path.join(dir, "Long table.docx"),
    await Packer.toBuffer(longDoc),
  );
  await load("Long table.docx");
  await p.locator(".page table").waitFor();
  await p.locator('.page p[style*="widows"]').first().waitFor();
  await click("Book layout");
  await p.waitForFunction(
    () => document.querySelector(".book .primary")?.disabled === false,
  );
  assert.equal(await label("First page number").inputValue(), "4");
  assert.equal(await label("Number style").inputValue(), "lowerRoman");
  assert.equal(await p.locator(".leaf .folio").first().innerText(), "iv");
  assert.equal(await p.locator(".leaf .folio").nth(1).innerText(), "v");
  const fragments = p.locator(".leaf table");
  assert.ok((await fragments.count()) > 1);
  assert.equal(
    await fragments.locator("thead").count(),
    await fragments.count(),
  );
  assert.deepEqual(
    (await fragments.locator("tbody tr").allTextContents()).map((t) =>
      t.trim(),
    ),
    Array.from({ length: 90 }, (_, i) => "Item " + (i + 1)),
  );
  assert.equal(await fragments.locator('[rowspan="3"]').count(), 30);
  for (const fragment of await fragments.all()) {
    assert.equal((await fragment.locator("tbody tr").count()) % 3, 0);
  }
  const groups = await p.locator(".leaf").evaluateAll((pages) =>
    pages.map((page) =>
      Array.from(page.querySelectorAll(".typeset>p"))
        .filter((p) => p.textContent.startsWith("Group "))
        .map((p) => p.textContent),
    ),
  );
  assert.equal(groups.flat().length, 90);
  for (const g of groups)
    assert.equal(g.length % 3, 0, "Keep-with-next chain split");
  await shot("Table");
  if (native) {
    for (const profile of ["cmyk", "pdfa", "pdfx"]) {
      const result = await p.evaluate(async (mode) => {
        const pdf = await window.office.printBytes();
        const output = await window.office.pressPDF(pdf, mode);
        const text = new TextDecoder("latin1").decode(output);
        return [
          text.startsWith("%PDF-"),
          text.includes("/OutputIntents"),
          text.includes("pdfaid:part"),
          text.includes("GTS_PDFX"),
        ];
      }, profile);
      assert.ok(result[0], profile);
      if (profile !== "cmyk") assert.ok(result[1], profile);
      if (profile === "pdfa") assert.ok(result[2]);
      if (profile === "pdfx") assert.ok(result[3]);
    }
    console.log(
      "Bundled Ghostscript CMYK, PDF/A and PDF/X output checks passed",
    );
  } else
    fs.writeFileSync(
      path.join(dir, "Long.pdf"),
      await p.pdf({ preferCSSPageSize: true, printBackground: true }),
    );
  assert.equal(await p.locator(".leaf sup[data-note]").count(), 1);
  const noteLeaf = p
    .locator(".leaf")
    .filter({ has: p.locator("sup[data-note]") });
  assert.match(
    await noteLeaf.locator(".footnotes").innerText(),
    /Keep this note with its marker/,
  );
  assert.equal(await p.locator(".leaf .footnotes>div").count(), 1);
  const fragmentsText = await p
    .locator(".leaf .typeset > p")
    .filter({ hasNotText: /^Group / })
    .evaluateAll((nodes) =>
      nodes.map((n) => {
        const range = document.createRange();
        range.selectNodeContents(n);
        return {
          text: n.textContent.replace("1", ""),
          lines: new Set(
            [...range.getClientRects()]
              .filter((r) => r.width > 0)
              .map((r) => Math.round(r.top)),
          ).size,
        };
      }),
    );
  assert.ok(fragmentsText.length > 1);
  assert.ok(fragmentsText.every((f) => f.lines >= 2));
  assert.equal(
    fragmentsText
      .map((f) => f.text)
      .join("")
      .trim(),
    passage.trim(),
  );
  await click("← Editor");
  await home();
  const book = new Excel.Workbook();
  const sales = book.addWorksheet("Sales"),
    regions = book.addWorksheet("Customers");
  sales.addRows([
    ["Customer", "Budget", "Spent"],
    ["A", 100, 50],
    ["B", 200, 125],
    ["A", 200, 100],
    ["C", 300, 225],
    ["A", 500, 300],
  ]);
  regions.addRows([
    ["ID", "Area"],
    ["A", "West"],
    ["B", "East"],
    ["C", "East"],
  ]);
  book.addWorksheet("Tiers").addRows([
    ["Spend", "Tier"],
    [50, "Low"],
    [100, "Low"],
    [125, "Low"],
    [225, "High"],
    [300, "High"],
  ]);
  const formulas = {
    H16: "MINVERSE(B2:C3)",
    H18: "MDETERM(B2:C3)",
    H19: "PERCENTOF(B2:B3,B2:B6)",
    A16: "SORTBY(A2:C6,B2:B6,-1,C2:C6,1)",
    E16: "ARRAYTOTEXT(A2:B3,1)",
    E17: "VALUETOTEXT(A2,1)",
    A11: "WRAPROWS(B2:B6,3,-1)",
    E11: "WRAPCOLS(B2:B6,3,-2)",
    H11: "EXPAND(B2:C3,3,3,-3)",
    E9: "TRIMMEAN(B2:B6,0.4)",
    F9: "PERMUTATIONA(4,3)",
    G9: "KURT(K2:K5)",
    E8: 'AVERAGEIFS(B2:B6,A2:A6,"A",C2:C6,">=100")',
    F8: "PERCENTRANK.INC(B2:B6,200)",
    G8: "PERCENTRANK.EXC(B2:B6,200)",
    H8: "PERCENTRANK(B2:B6,400)",
    E2: "PERCENTILE.INC(B2:B6,0.5)",
    E3: "RANK.AVG(200,B2:B6)",
    E4: "MODE.SNGL(B2:B6)",
    E5: 'NUMBERVALUE("1.000,25",",",".")',
    F2: "TOCOL(B2:C3)",
    G2: "TOROW(B2:C3)",
    G4: "FORECAST.LINEAR(4,B2:B3,K2:K3)",
    G5: "QUARTILE.EXC(B2:B6,2)",
    G6: "XIRR(L2:L3,M2:M3)",
  };
  sales.getCell("K2").value = 1;
  sales.getCell("K3").value = 2;
  sales.getCell("K4").value = 3;
  sales.getCell("K5").value = 4;
  sales.getCell("L2").value = -100;
  sales.getCell("L3").value = 110;
  sales.getCell("M2").value = 44000;
  sales.getCell("M3").value = 44365;
  for (const [k, formula] of Object.entries(formulas))
    sales.getCell(k).value = { formula, result: 0 };
  await book.xlsx.writeFile(path.join(dir, "Metrics.xlsx"));
  await load("Metrics.xlsx");
  await p.locator(".sheetTabs").getByText("Sales").waitFor();
  for (const [k, v] of Object.entries({
    H16: 0.05,
    I16: -0.02,
    H17: -0.08,
    I17: 0.04,
    H18: 2500,
    H19: 300 / 1300,
    B16: 500,
    C18: 100,
    C19: 125,
    B20: 100,
    A11: 100,
    B12: 500,
    C12: -1,
    E13: 200,
    F11: 300,
    F13: -2,
    H11: 100,
    I12: 125,
    J13: -3,
    E9: 700 / 3,
    F9: 64,
    G9: -1.2,
    E8: 350,
    F8: 0.25,
    G8: 0.333,
    H8: 0.875,
    E2: 200,
    E3: 3.5,
    E4: 200,
    E5: 1000.25,
    F5: 125,
    H2: 50,
    G4: 400,
    G5: 200,
    G6: 0.1,
  })) {
    const actual = await label(k).inputValue();
    assert.ok(
      Math.abs(Number(actual) - v) < 1e-7,
      k + " got " + actual + " expected " + v,
    );
  }
  assert.equal(await label("E16").inputValue(), '{"A",100;"B",200}');
  assert.equal(await label("E17").inputValue(), '"A"');
  await click("Formulas");
  await click("VBA worksheet macros");
  const editor = label("VBA source"),
    example = await editor.inputValue();
  await editor.fill(`Sub Main()
  Dim lastRow As Long, cursor As Long
  lastRow = Cells(Rows.Count, "N").End(xlUp).Row
  Range("N2").Value = 5
  Range("N3").Value = 12
  Range("N5").Value = 8
  lastRow = Cells(Rows.Count, "N").End(xlUp).Row
  For Each c In Range(Cells(2, "N"), Cells(lastRow, "N"))
    If Not IsEmpty(c.Value) And _
       IsNumeric(c.Value) Then
       If c.Value Mod 2 = 0 Then c.Value = c.Value ^ 2 Else c.Value = c.Value + 1
    End If
  Next c
  cursor = 2
  While cursor < lastRow
    cursor = cursor + 1
  Wend
  Cells(6,"N").Value = cursor
End Sub`);
  await click("Preview macro");
  await p.getByText("4 cells targeted", { exact: true }).waitFor();
  assert.equal(await label("N2").inputValue(), "");
  await click("Apply macro");
  for (const [key, expected] of Object.entries({
    N2: "6",
    N3: "144",
    N4: "",
    N5: "64",
    N6: "5",
  }))
    assert.equal(await label(key).inputValue(), expected);
  await editor.fill('Range("N2:N6").ClearContents');
  await click("Preview macro");
  await click("Apply macro");
  assert.equal(await label("N2").inputValue(), "");
  console.log("VBA dynamic range preview, apply and clear passed");
  await editor.fill(`Sub Main()
    Range("N2").Formula = "=$B2-$C2"
    Range("N2:N6").FillDown
    Range("N2:N6").Copy Destination:=Range("D2")
  End Sub`);
  await click("Preview macro");
  await p.getByText("10 cells targeted",{exact:true}).waitFor();
  assert.equal(await label("N6").inputValue(),"");
  assert.equal(await label("D6").inputValue(),"");
  await click("Apply macro");
  for (const col of ["N","D"])
    for(const [i,amount] of ["50","75","100","75","200"].entries())
      assert.equal(await label(col+(i+2)).inputValue(),amount);
  await editor.fill('Range("N2:N6").ClearContents\nRange("D2:D6").ClearContents');
  await click("Preview macro");
  await click("Apply macro");
  console.log("VBA FillDown and Copy Destination preview, apply and recalculation passed");
  await editor.fill(`Dim amounts As Variant, r As Long, output() As Variant
amounts = Range("B2:B6").Value2
ReDim output(1 To 1, 1 To 1)
For r = LBound(amounts, 1) To UBound(amounts, 1)
  ReDim Preserve output(1 To 1, 1 To r)
  output(1, r) = amounts(r, 1) - Cells(r + 1, 3).Value
Next r
For r = 1 To UBound(output,2)
  amounts(r,1) = output(1,r)
Next r
Range("N2").Resize(UBound(amounts), UBound(amounts, 2)).Value = amounts`);
  await click("Preview macro");
  await p.getByText("5 cells targeted", { exact: true }).waitFor();
  assert.equal(await label("N2").inputValue(), "");
  await click("Apply macro");
  for (const [i, v] of ["50", "75", "100", "75", "200"].entries())
    assert.equal(await label("N" + (i + 2)).inputValue(), v);
  await editor.fill('Range("N2:N6").ClearContents');
  await click("Preview macro");
  await click("Apply macro");
  console.log("VBA worksheet arrays preview and apply passed");
  await editor.fill(`Sub Main()
Dim due As Date
due = DateAdd("m",1,#1/31/2024#)
Range("N2").Value = MonthName(Month(due)) & " " & Day(due)
Range("N3").Value = DateDiff("d",DateSerial(2024,1,31),due)
End Sub`);
  await click("Preview macro");
  await p.getByText("2 cells targeted", { exact: true }).waitFor();
  assert.equal(await label("N2").inputValue(), "");
  await click("Apply macro");
  assert.equal(await label("N2").inputValue(), "February 29");
  assert.equal(await label("N3").inputValue(), "29");
  await editor.fill('Range("N2:N3").ClearContents');
  await click("Preview macro");
  await click("Apply macro");
  console.log("VBA month-end date preview and apply passed");
  await editor.fill('Range("D1").Value = "Changed"\nUnsupportedAction');
  await click("Preview macro");
  await p.getByText(/Unsupported statement/).waitFor();
  assert.equal(await label("D1").inputValue(), "");
  await p.locator(".toast").click();
  await editor.fill(`Sub Main()
Dim block As Range
Set block = Range("$B$2").Resize(5,2)
Call Balance(block)
Range("N7").Value = Application.WorksheetFunction.Sum(block.Columns.Count, block.Rows.Count, Range("N2:N6"))
Range("N8").Value = WorksheetFunction.Average(block)
Range("N9").Value = block.Cells(5,2).Address
End Sub
Sub Balance(ByVal inputRange As Range)
Dim c As Range
For Each c In inputRange.Resize(,1).Cells
  With c.Offset(,12)
    .Value = c.Value - c.Offset(0,1).Value
    .Font.Bold = True
  End With
Next c
End Sub`);
  await click("Preview macro");
  await p.getByText("8 cells targeted").waitFor();
  assert.equal(await label("N2").inputValue(), "");
  await click("Apply macro");
  for (const [k, v] of [
    ["N2", "50"],
    ["N3", "75"],
    ["N4", "100"],
    ["N5", "75"],
    ["N6", "200"],
    ["N7", "507"],
    ["N8", "210"],
    ["N9", "$C$6"],
  ])
    assert.equal(await label(k).inputValue(), v);
  await editor.fill(
    'Range("N2").Value = 99\nRange("A1").Offset(-1,0).Value = 3',
  );
  await click("Preview macro");
  await p.getByText("Range outside worksheet").waitFor();
  await p.locator(".toast").click();
  assert.equal(await label("N2").inputValue(), "50");
  console.log("VBA range iteration, nested With and rollback passed");
  await editor.fill(
    'Range("N2").Value = Mid("Omega",2,3)\nRange("N3").Value = InStr("Office","ice")\nRange("N4").Value = Fix(-2.9)\nRange("N5").Value = Replace("xaba","a","$$",2,1)\nRange("N6").Value = InStrRev("abcabc","bc",5)\nRange("N7").Value = Sqr(81)',
  );
  await click("Preview macro");
  await click("Apply macro");
  for (const [k, v] of [
    ["N2", "meg"],
    ["N3", "4"],
    ["N4", "-2"],
    ["N5", "$$ba"],
    ["N6", "2"],
    ["N7", "9"],
  ])
    assert.equal(await label(k).inputValue(), v);
  console.log("VBA substring, search and numeric conversions passed");
  await label("Import VBA source").setInputFiles(
    path.resolve("docs/PrintQueue.bas"),
  );
  await p.waitForFunction(() =>
    document
      .querySelector('[aria-label="VBA source"]')
      ?.value.includes("PR-104"),
  );
  await click("Preview macro");
  await p.getByText("3 cells targeted", { exact: true }).waitFor();
  assert.equal(await label("N2").inputValue(), "meg");
  await click("Apply macro");
  for (const [k, v] of [
    ["N2", "PR-104, pr-105, PR-hold"],
    ["N3", "2"],
    ["N4", "PR-review"],
  ])
    assert.equal(await label(k).inputValue(), v);
  console.log(
    "VBA PrintQueue.bas import, text filtering, Like, preview and apply passed",
  );
  await label("Import VBA source").setInputFiles(path.resolve("docs/FindJobs.bas"));
  await p.waitForFunction(() =>
    document.querySelector('[aria-label="VBA source"]')?.value.includes("FindNext"),
  );
  await click("Preview macro");
  await p.getByText("2 cells targeted", { exact: true }).waitFor();
  assert.equal(await label("O2").inputValue(), "");
  await click("Apply macro");
  assert.equal(await label("O1").inputValue(), "Press jobs");
  assert.equal(await label("O2").inputValue(), "2");
  console.log("VBA FindJobs.bas import, preview, FindNext wraparound and apply passed");
  await label("Import VBA source").setInputFiles(path.resolve("docs/PrintQuote.bas"));
  await p.waitForFunction(() =>
    document.querySelector('[aria-label="VBA source"]')?.value.includes("ParamArray charges"),
  );
  const priorQuote = await label("O6").inputValue();
  await click("Preview macro");
  await p.getByText("4 cells targeted", { exact: true }).waitFor();
  assert.equal(await label("O6").inputValue(), priorQuote);
  await click("Apply macro");
  for (const [key, expected] of [["O4","Print quote"],["O5","Flyers"],["O6","515"],["O7","300"]])
    assert.equal(await label(key).inputValue(), expected);
  console.log("VBA PrintQuote.bas import, named calls, skipped rate, missing discount, ParamArray, preview and apply passed");
  await label("Import VBA source").setInputFiles(path.resolve("docs/JobCollection.bas"));
  await p.waitForFunction(() =>
    document.querySelector('[aria-label="VBA source"]')?.value.includes("PriorityJob"),
  );
  const queue = ["Print queue", "Rush cards", "Booklets", "Proof", "3", "Rush cards"];
  const queueValues = () => Promise.all(queue.map((_, i) => label("O" + (9+i)).inputValue()));
  const beforeQueue = await queueValues();
  await click("Preview macro");
  await p.getByText("6 cells targeted", {exact:true}).waitFor();
  assert.deepEqual(await queueValues(),beforeQueue);
  await click("Apply macro");
  assert.deepEqual(await queueValues(),queue);
  await editor.fill('Dim jobs As New Collection\njobs.Add 1, "job"\nRange("O9").Value = "changed"\njobs.Add 2, "JOB"');
  await click("Preview macro");
  await p.getByText("Expected a unique, nonempty Collection key").waitFor();
  await p.locator(".toast").click();
  assert.deepEqual(await queueValues(),queue);
  console.log("VBA JobCollection.bas preview, ordered jobs, keyed lookup, apply and duplicate key rollback passed");
  await label("Import VBA source").setInputFiles(path.resolve("docs/ProductTotals.bas"));
  await p.waitForFunction(() =>
    document.querySelector('[aria-label="VBA source"]')?.value.includes("RecordOrder"),
  );
  const groupedOrders = ["Cards","200","Posters","250","2"];
  const readOrders = () => Promise.all(groupedOrders.map((_,i)=>label("O"+(17+i)).inputValue()));
  const originalOrders = await readOrders();
  await click("Preview macro");
  await p.getByText("5 cells targeted",{exact:true}).waitFor();
  assert.deepEqual(await readOrders(),originalOrders);
  await click("Apply macro");
  assert.deepEqual(await readOrders(),groupedOrders);
  await editor.fill('Dim d As New Scripting.Dictionary\nd.CompareMode = vbTextCompare\nd.Add "Job", 1\nRange("O17").Value = "changed"\nd.Add "JOB", 2');
  await click("Preview macro");
  await p.getByText("Duplicate Dictionary key",{exact:true}).waitFor();
  await p.locator(".toast").click();
  assert.deepEqual(await readOrders(),groupedOrders);
  console.log("VBA ProductTotals.bas dictionary grouping, preview, apply and duplicate key rollback passed");
  await editor.fill(`For i = 2 To 6
  If Cells(i, 2).Value > 200 Then
    Cells(i, 14).Value = "Large"
  ElseIf Cells(i, 2).Value = 200 Then
    Cells(i, 14).Value = "Medium"
  Else
    Cells(i, 14).Value = "Small"
  End If
Next i`);
  await click("Preview macro");
  await p.getByText("5 cells targeted").waitFor();
  await click("Apply macro");
  for (const [k, v] of [
    ["N2", "Small"],
    ["N3", "Medium"],
    ["N6", "Large"],
  ])
    assert.equal(await label(k).inputValue(), v);
  await editor.fill("Do\nCells(2,14).Value = 0\nLoop");
  await click("Preview macro");
  await p.getByText("Macro limit reached").waitFor();
  await p.locator(".toast").click();
  assert.equal(await label("N2").inputValue(), "Small");
  await editor.fill(`i = 2
Do While i <= 6
  If Cells(i,2).Value > 200 Then
    Exit Do
  End If
  i = i + 1
Loop
Do
  i = i - 1
Loop Until i = 3
For j = 1 To 10
  If j = 4 Then
    Exit For
  End If
Next j
Cells(7, 14).Value = i + j`);
  await click("Preview macro");
  await click("Apply macro");
  assert.equal(await label("N7").inputValue(), "7");
  await editor.fill(`For i = 2 To 6
  Select Case Cells(i, 2).Value
  Case 1 To 100
    Cells(i,14).Value = 1
  Case 200, 300
    Cells(i,14).Value = 2
  Case Is > 400
    Cells(i,14).Value = 3
  Case Else
    Cells(i,14).Value = 4
  End Select
Next i`);
  await click("Preview macro");
  await click("Apply macro");
  for (const [k, v] of [
    ["N2", "1"],
    ["N3", "2"],
    ["N5", "2"],
    ["N6", "3"],
  ])
    assert.equal(await label(k).inputValue(), v);
  const file = path.join(dir, "Standalone.xlsm");
  await fixture(path.join(dir, "Metrics.xlsx"), file);
  await label("Import VBA source").setInputFiles(file);
  await p.waitForFunction(() =>
    document
      .querySelector('[aria-label="VBA source"]')
      .value.includes("RecordNet"),
  );
  assert.equal(await label("N2").inputValue(), "1");
  await click("Preview macro");
  await p.getByText("5 cells targeted").waitFor();
  await click("Apply macro");
  assert.equal(await label("N2").inputValue(), "50");
  assert.equal(await label("N6").inputValue(), "200");
  await editor.fill(`Sub Add(ByRef x As Long, ByVal y As Long)
 x = x + y
 y = 999
End Sub
Sub Main()
 a = 2
 b = 3
 Call Add(a, b)
 Cells(8,14).Value = a * 10 + b
End Sub`);
  await click("Preview macro");
  await click("Apply macro");
  assert.equal(await label("N8").inputValue(), "53");
  await editor.fill(example);
  await click("Preview macro");
  await p.getByText("7 cells targeted").waitFor();
  await shot("Macro");
  await click("Apply macro");
  assert.equal(await label("D7").inputValue(), "500");
  await click("Data");
  await label("Range").fill("A1:D6");
  await click("Data model");
  await label("Related table").selectOption("Customers");
  await label("Lookup range").fill("A1:B4");
  await label("Group by").selectOption("1");
  await label("DAX measures").fill(
    `Revenue = SUM(Sales[Budget])
Buyers = DISTINCTCOUNT(Sales[Customer])
Average per customer = DIVIDE([Revenue], [Buyers], 0)
Names = VAR clients = VALUES(Sales[Customer])
RETURN CONCATENATEX(clients, Sales[Customer], ", ", Sales[Customer], ASC)
Highest buyer = VAR clients = DISTINCT(Sales[Customer]) RETURN MAXX(clients,[Revenue])
Literal = "=2+2"
Single buyer = HASONEVALUE([Customer])
Small buyers = VAR smallList = CALCULATETABLE(VALUES([Customer]),FILTER(Sales,[Budget]<200))
RETURN COUNTROWS(INTERSECT(VALUES([Customer]), smallList))
Other sales = VAR smallList = CALCULATETABLE(VALUES([Customer]),FILTER(Sales,[Budget]<200))
RETURN CALCULATE([Revenue], EXCEPT(VALUES([Customer]),smallList))
Leader sales = CALCULATE([Revenue],TOPN(1,ALLSELECTED(Sales[Customer]),[Revenue]))
Rank at 250 = RANKX(ALLSELECTED(Sales[Customer]),[Revenue],250,,DENSE)
Workdays = VAR startDay = DATE(2024,1,1) RETURN NETWORKDAYS(startDay,startDay+INT([Revenue]/100))`,
  );
  await p.getByText("Grand total", { exact: true }).waitFor();
  await shot("Measures");
  await click("Create report");
  await p.locator(".sheetTabs").getByText("Model 1").waitFor();
  for (const [k, v] of Object.entries({
    A2: "West",
    B2: "800",
    C2: "1",
    D3: "250",
    B4: "1300",
    D4: "433.3333333333333",
    E2: "A",
    E3: "B, C",
    E4: "A, B, C",
    F4: "800",
    G4: "=2+2",
    I4: "1",
    J4: "500",
    K2: "800",
    K3: "300",
    K4: "800",
    L2: "2",
    L3: "2",
    L4: "3",
    M4: "10",
  })) {
    const actual = await label(k).inputValue();
    assert.ok(
      actual === v || Math.abs(Number(actual) - Number(v)) < 1e-6,
      k + " got " + actual,
    );
  }
  await p.locator(".sheetTabs").getByText("Sales").click();
  await label("B2").fill("200");
  await p.locator(".sheetTabs").getByText("Model 1").click();
  if (!(await p.locator(".desk").count())) await click("Data");
  await click("Edit data model");
  p.once("dialog", (d) => d.accept());
  await click("Refresh report");
  await p.waitForFunction(
    () => document.querySelector('[aria-label="B4"]')?.value === "1400",
  );
  assert.equal(await label("M4").inputValue(), "11");
  console.log("DAX NETWORKDAYS refreshed from 10 to 11 working days");
  assert.equal(await label("F4").inputValue(), "900");
  assert.equal(await label("I4").inputValue(), "0");
  assert.equal(await label("J4").inputValue(), "1400");
  assert.equal(await label("K4").inputValue(), "900");
  console.log(
    "DAX peer ranking and leader revenue refreshed after a source edit",
  );
  console.log("DAX customer sets refreshed after a source edit");
  assert.equal((await label("H2").inputValue()).toUpperCase(), "TRUE");
  assert.equal((await label("H4").inputValue()).toUpperCase(), "FALSE");
  console.log("DAX variables, buyer lists, text, booleans and refresh passed");
  await click("Edit data model");
  await label("Report columns").selectOption("0");
  await label("DAX measures").fill(
    "Balance = SUMX(Sales, Sales[Budget] - Sales[Spent])\nHigh = SUMX(Sales, IF(Sales[Budget] > 200, 1, 0))",
  );
  await p.getByText("Total · Balance", { exact: true }).waitFor();
  await shot("Matrix");
  p.once("dialog", (d) => d.accept());
  await click("Refresh report");
  await p.waitForFunction(
    () => document.querySelector('[aria-label="H4"]')?.value === "600",
  );
  for (const [k, v] of [
    ["B2", "450"],
    ["D3", "75"],
    ["F3", "75"],
    ["H3", "150"],
    ["I4", "2"],
  ])
    assert.equal(await label(k).inputValue(), v, k);
  await click("Edit data model");
  await label("Report columns").selectOption("-1");
  await label("DAX measures").fill(`Revenue = SUM(Sales[Budget])
Large = CALCULATE([Revenue], FILTER(Sales, Sales[Budget] > 200))
West = COUNTROWS(FILTER(Sales, RELATED(Customers[Area]) = "West"))
Balance = SUMX(FILTER(Sales, Sales[Spent] >= 100), Sales[Budget] - Sales[Spent])
All revenue = CALCULATE([Revenue], ALL(Sales))
Single = IF(HASONEVALUE(Sales[Customer]), 1, 0)
Count = CALCULATE(DISTINCTCOUNTNOBLANK(Sales[Customer]), REMOVEFILTERS(Sales))
Default = COALESCE(BLANK(), 42)
Payment = PMT(0, 9, -[Revenue])
Future = ROUND(FV(0.1, 2, -100, 0, 1), 2)
Current = ROUND(PV(0.1, 2, 0, -121), 2)`);
  await label("Filter field").selectOption("0");
  await label("Filter value").selectOption({ label: "A" });
  await p.getByText("Grand total", { exact: true }).waitFor();
  await shot("Filtered");
  p.once("dialog", (d) => d.accept());
  await click("Refresh report");
  await p.waitForFunction(
    () => document.querySelector('[aria-label="B3"]')?.value === "900",
  );
  for (const [k, v] of [
    ["A3", "Grand total"],
    ["C3", "500"],
    ["D3", "3"],
    ["E3", "300"],
    ["F3", "1400"],
    ["G3", "1"],
    ["H3", "3"],
    ["I3", "42"],
    ["J3", "100"],
    ["K3", "231"],
    ["L3", "100"],
  ])
    assert.equal(await label(k).inputValue(), v, k);
  await click("Edit data model");
  await label("Filter field").selectOption("-1");
  await label("Second lookup").selectOption("Tiers");
  await label("Second range").fill("A1:B6");
  await label("Second many").selectOption("2");
  await label("Report columns").selectOption("101");
  await label("DAX measures").fill(`Middle = MEDIANX(Sales, ABS(Sales[Budget]))
West high = SUMX(Sales, IF(AND(RELATED(Customers[Area]) = "West", RELATED(Tiers[Tier]) = "High"), Sales[Budget], 0))
Category = SWITCH(SELECTEDVALUE(Sales[Customer], "Multiple"), "A", 1, 0)`);
  await p.getByText("Total · Middle", { exact: true }).waitFor();
  await shot("Relationships");
  p.once("dialog", (d) => d.accept());
  await click("Refresh report");
  await p.waitForFunction(
    () => document.querySelector('[aria-label="I4"]')?.value === "500",
  );
  for (const [k, v] of [
    ["B4", "200"],
    ["E4", "400"],
    ["H4", "200"],
    ["F2", "500"],
    ["J2", "1"],
    ["J4", "0"],
  ])
    assert.equal(await label(k).inputValue(), v, k);
  await click("Edit data model");
  await label("Report columns").selectOption("-1");
  await label("DAX measures")
    .fill(`Population = ROUND(VAR.P(Sales[Budget]),0) + ROUND(1.005,2) - 1.01
Sample = VARX.S(Sales, Sales[Budget])
Deviation = STDEV.P(Sales[Budget])
Scaled = STDEVX.S(Sales, Sales[Budget] * 2)
Upper = PERCENTILE.INC(Sales[Budget], 0.75)
Center = PERCENTILEX.EXC(Sales, Sales[Budget], 0.5)
With ties = COUNTROWS(TOPN(3, Sales, Sales[Budget]))
First two = SUMX(TOPN(2, Sales, Sales[Budget], ASC, Sales[Spent], DESC), Sales[Spent])
Skipped = RANKX(Sales, Sales[Budget], 100, DESC, SKIP)
Dense = RANKX(Sales, Sales[Budget], 100, DESC, DENSE)
Combined = COUNTROWS(FILTER(Sales, Sales[Budget] = 500 || Sales[Budget] = 200 && Sales[Spent] >= 100))
No large = IF(ISEMPTY(FILTER(Sales, Sales[Budget] > 400)), 1, 0)`);
  await p.getByText("Population", { exact: true }).first().waitFor();
  p.once("dialog", (d) => d.accept());
  await click("Refresh report");
  await p.waitForFunction(
    () => document.querySelector('[aria-label="B4"]')?.value === "13600",
  );
  for (const [k, v] of Object.entries({
    B2: 20000,
    B3: 2500,
    B4: 13600,
    C4: 17000,
    D4: Math.sqrt(13600),
    E4: 2 * Math.sqrt(17000),
    F4: 300,
    G4: 200,
    H4: 5,
    I4: 225,
    J4: 6,
    K4: 4,
    L4: 3,
    M4: 0,
    H2: 3,
    I2: 150,
    J2: 4,
    K2: 3,
    L2: 2,
    M2: 0,
    H3: 2,
    I3: 350,
    J3: 3,
    K3: 3,
    L3: 1,
    M3: 1,
  })) {
    const actual = await label(k).inputValue();
    assert.ok(
      actual !== "" && Math.abs(Number(actual) - v) < 0.00001,
      k + " got " + actual,
    );
  }
  console.log("DAX TOPN, RANKX, ISEMPTY and compound filters passed");
  console.log("Grouped DAX dispersion and percentile measures passed");
  console.log(
    "ByRef and ByVal, MINVERSE, MDETERM, PERCENTOF, MEDIANX and DOCX Roman folios passed",
  );
  console.log(
    "Standalone module import and procedure calls, two relationships, DAX, SORTBY, array text and keep chains passed",
  );
  console.log(
    "Widow control, Select Case, WRAPROWS, WRAPCOLS, EXPAND, DAX filter removal and blanks passed",
  );
  console.log(
    "Merged row groups, conditional loops and rollback, KURT, TRIMMEAN, PERMUTATIONA, DAX filters and related lookups passed",
  );
  console.log(
    "Table continuation, AVERAGEIFS, percentile ranks, VBA branches, matrix totals and row measures passed",
  );
  console.log(
    "Section PDF, formula calculations, macro isolation, DAX measures, relationship and report refresh passed",
  );
  await home();
  await coverage39(p, dir, native);
}
