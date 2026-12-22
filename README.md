# Omega Office 1.1.0

Omega Office brings documents, spreadsheets, presentations and slideshow videos together in one offline Windows app. No Microsoft Office installation or cloud account is required.

**[Previous Windows installer (1.0.0)](https://github.com/pastemedia/Omega-Office/releases/download/v1.0.0/OmegaOffice-Setup-x64.exe)** · [Build from source](#build-and-test) · [License](LICENSE)

![Omega Office home with Writer, Sheets, Slides and Video](docs/home.png)

| Tool | What you can do |
| --- | --- |
| Writer | Edit DOCX, review changes and create personalized letters from a spreadsheet. |
| Sheets | Work with XLSX, formulas, charts, pivot summaries and business templates. |
| Slides | Create presentations, open and save PPTX, and present offline. |
| Video | Turn photos and slides into MP4 videos with adjustable Ken Burns motion and music. |

## Pictures and shortcuts in 1.1

Drop PNG, JPEG or WebP files into an open editor or press **Ctrl+Alt+I**. Writer inserts pictures into the text at the drop point. Sheets anchors them at the target cell, Slides places them on the slide and Video adds photo scenes. Drag an existing picture to another paragraph, cell or slide position. For photos in Video use the timeline to reorder scenes.

Click a picture. Drag its blue corner to resize proportionally, or focus the resize handle and use the arrow keys. Select **Picture Format** or press **Ctrl+Alt+F**. Drag a crop rectangle, move it, or adjust the edge sliders. Adjust brightness, contrast, saturation, hue, grayscale or sepia, rotate or flip. In Video select a photo scene first. Apply creates new PNG pixels in the project and leaves the source file alone. Undo restores the previous picture. In a saved and reopened project the cropped area outside the frame is no longer available. Keep the original file. Photo formatting is for still pictures. The edited PNG must fit within 16 million data URL characters.

Press **F1** or click the keyboard icon beside the project name for shortcuts specific to the current editor. **Ctrl+N** creates a new project, **Ctrl+O** opens one, **Ctrl+S** exports an Omega project and **Ctrl+Shift+S** opens export options. **Ctrl+P** prints from Writer, Sheets or Slides. Text fields retain native editing shortcuts.

## Windows 10 and 11

For the portable version, extract the complete ZIP and run **Omega Office.exe**. For a per-user installation, run **OmegaOffice-Setup-x64.exe**. Verify the file against a separately authenticated SHA-256 digest before installing. Unsigned and self-signed builds can both produce unknown publisher or SmartScreen warnings.

[Version 1.0.0 downloads and hashes](https://github.com/pastemedia/Omega-Office/releases/tag/v1.0.0) · [Release review](docs/Release-1.0.md)

The v1 installer is self-signed. Windows can show an unknown publisher. Leave Windows protections enabled. The built-in update verifier requires a trusted publisher and rejects self-signed installers. Use the GitHub release page for manual downloads.

### Testing new builds

Under GitHub Actions, choose **Windows stability → Run workflow** and enable **Build and retain a tested self-signed Windows preview**. The Windows runner extracts the installer and portable ZIP, compares every file to the signed build and runs the desktop suite on the extracted installer payload. Only successful runs offer the preview artifact. Sign in to GitHub to download it within seven days. The ZIP includes the installer, portable ZIP, source, public certificate, build details and SHA-256 hashes. Compare the hashes with the Windows test log. This check does not exercise the installer wizard.

Maintainers can also request the same self-signed Windows tests and seven-day download by updating `docs/windows-preview-version.txt` on `main`. The build uses the version in `package.json`.

### Self-signed preview builds

On Windows with the Windows 10 or 11 SDK signing tools installed, run `npm run win:selfsigned` after installing dependencies. This signs the app before packaging and then signs the installer with the same one-use code signing certificate. The build prints SHA-256 hashes and exports only the public certificate under release. It removes the temporary non-exportable key on completion. Each run creates a different identity.

A self-signed preview has no trusted timestamp or independently verified publisher. Do not install its certificate in a Windows trust store. These builds cannot authorize automatic updates. Use `npm run win:signed` with a trusted signing identity for production. The normal `npm run win` does not create a temporary certificate.

## MP4 export in Video

Music and narration are limited to the duration of the rendered frames. The Windows test decodes the result with the included FFmpeg executable and checks motion and audio near both ends of a one-second clip.

## Large workbook editing in Sheets 0.145

Undo and redo now return to the worksheet where you edited the cell. Single-cell edits keep a compact history, and the editor builds the full grid for sorting only when requested. The [15-area review and benchmark](docs/Progress-0.145.md) includes instructions for reproducing the 25,000-row test.

## Reusable Power Pivot snapshots in Sheets 0.144

Use **Import Power Pivot** to read the stored tables of a supported Excel workbook on Windows. Choose **Export → XLSX with Omega reports** to keep available measures and relationship choices, even before creating a report. Plain XLSX omits these Omega settings.

Reopen the exported workbook and select **Data → Data model** on the source sheet. Choose a measure and **Add to preview** to include its dependencies. If the same lookup table has more than one key, use **Imported relationship** to switch between them. For example, compare monthly sales by order date and shipment date. The saved report remembers its choice. Creating a new report starts with the source model’s active relationships.

The snapshot stores worksheet data and editable Omega metadata. It does not include Excel’s binary model, refresh its external sources or change the original workbook. Use the original file for native Power Pivot editing. Only supported many-to-one links and measure expressions are available. The combined Omega report metadata limit is 2 MB.

## First and last recorded values in Sheets 0.143

Use **Data → Edit data model** to compare the first and last observations in a group. Use a source column with numeric dates or consistently padded YYYY-MM-DD text. For stock counts grouped by Product, try these measures.

```text
All counts = SUM([Units])
First count = FIRSTNONBLANK([Day],[All counts])
Latest count = LASTNONBLANK([Day],[All counts])
Opening units = FIRSTNONBLANKVALUE([Day],SUM([Units]))
Closing units = LASTNONBLANKVALUE([Day],[All counts])
Last per product = SUMX(VALUES([Product]),[Closing units])
```

A recorded zero counts. Multiple entries on the same day contribute to the same sum. On the grand total row, **Closing units** shows the count on the latest recorded day. **Last per product** adds each product’s latest count, including products counted earlier. The first two date expressions use a measure to evaluate the sum for each day. A bare SUM in FIRSTNONBLANK or LASTNONBLANK retains the outer filter context. The VALUE functions filter the expression for each candidate automatically.

Choose **XLSX with Omega reports** to keep the editable measures in the workbook. These functions accept a single source column as their first argument. They run in Omega’s offline report engine and do not create a native Power Pivot binary model.

## Sort and remove duplicates in Sheets VBA 0.142

Open a **blank sheet** and select **Formulas → VBA worksheet macros → Import VBA source**. Choose [RankOrders.bas](docs/RankOrders.bas) and preview the changes. The sample writes six orders, sorts by stock, copies and customer, then keeps the largest run for each customer and stock combination. Apply it to see five orders totaling 1,300 copies. Undo restores the blank sheet.

`Range.Sort` accepts up to three key columns, ascending or descending order, case sensitivity and numeric text options. `Range.RemoveDuplicates` accepts a single one-based column or an array of column numbers relative to the range. It keeps the first matching row, compacts the selection and clears the unused cells at the bottom. Use `Header:=xlYes` to preserve column labels. Sorting follows English text order. These operations support top-to-bottom ranges on the active sheet. Header guessing, horizontal sorting and custom sort lists are unsupported. Apply newly written formulas before using their calculated values as keys.

## Named spill ranges in Sheets 0.141

Put a count in B2 and enter `=SEQUENCE(B2,1,100,100)` in B5. In **Formulas**, set **Range** to B5 and **Range name** to BatchCopies. Check **Follow spilled range** and select **Define name**. Use `=SUM(BatchCopies)` on any worksheet. Changing B2 from 3 to 4 updates the sum from 600 to 1,000. Clear the checkbox to define a fixed range instead.

XLSX export stores the name as `_xlfn.ANCHORARRAY('Sheet1'!$B$5)` for a sheet called Sheet1. The supported case is a workbook name pointing to a single absolute spill anchor. Sheet-local names, relative definitions and arbitrary named expressions are outside this feature. Existing named LAMBDA functions use their own editor.

## Facing chapters in Writer 0.140

For a double-sided book, use **Odd page** to start a section on the right or **Even page** to start on the left. The desktop **Export → PDF** command measures the current text before inserting any required blank pages. Each blank uses the preceding section’s paper and orientation. It counts toward the page totals and carries no running text or page number. Restarting page numbers changes the printed label and leaves the physical side unchanged.

Book layout also clears running text on these blank pages. DOCX keeps the section breaks so another editor can repaginate. Direct browser printing still depends on the browser’s treatment of left and right breaks. For predictable duplex output, print the exported PDF with blank-page skipping disabled.

## Product and region comparisons in Sheets 0.139

Use **Data → Edit data model** on a report with a source named Runs and fields Product, Region and Sales. Try these measures together.

```dax
Net = SUM([Sales])
Pairs = COUNTROWS(SUMMARIZE(Runs,[Product],[Region]))
Priority = COALESCE(CALCULATE([Net],KEEPFILTERS(TREATAS({("Books","East"),("Cards","West")},[Product],[Region]))),0)
Largest pair = MAXX(SUMMARIZE(Runs,[Product],[Region],"Pair sales",[Net]),[Pair sales])
```

For the sample paid orders, Books in East account for 130 and Cards in West for 60. Priority totals 190 and excludes the other two combinations. Removing KEEPFILTERS replaces the matching axis filters, so every cell compares against the same paired total. SUMMARIZE groups the two East book orders before MAXX compares their combined value with other product and region pairs.

Use **XLSX with Omega reports** to keep the measure definitions. Open the exported file in Sheets, edit the source and choose **Refresh report**. Other spreadsheet readers can read the saved results. This export stores report definitions as Omega metadata.

SUMMARIZE groups source records by one or more distinct source columns and accepts named scalar expressions. TREATAS supports scalar lists, tuple lists, projected columns and grouped keys in CALCULATE and CALCULATETABLE. Supply the target columns in input order. Grouped keys used by TREATAS must omit named expressions. These operations currently target columns in one source table. Cross-model relationships and full DAX query syntax remain outside this implementation.

Run `node tests/daxGroups.mjs` to check totals, duplicate and missing pairs, filter replacement, nested filters, TOPN and invalid arguments.

## VBA worksheet functions in Sheets 0.138

Open a blank sheet and choose **Formulas → VBA worksheet macros → Import VBA source**. Select [PressSummary.bas](docs/PressSummary.bas), read it and choose **Preview macro**. The example writes 25 cells in A1:C5 and E1:F5. **Apply macro** produces 450 printed book copies, three printed jobs, a first card run of 200, a rounded average of 216.67 and Books as the first held job. **Discard preview** leaves the sheet alone. Large previews show 30 changes per page.

The standalone interpreter accepts these 71 additional calculations through WorksheetFunction, Application.WorksheetFunction and direct Application calls. Use underscores for dotted function names, for example `WorksheetFunction.Percentile_Inc(Range("B2:B5"), 0.25)`.

- VLOOKUP, HLOOKUP, XLOOKUP, LOOKUP, INDEX, MATCH, XMATCH, TRANSPOSE
- COUNTIF, COUNTIFS, COUNTBLANK, SUMIF, SUMIFS, SUMPRODUCT, AVERAGEIF, AVERAGEIFS, MAXIFS, MINIFS
- ROUND, ROUNDDOWN, ROUNDUP, MROUND, CEILING, CEILING.MATH, FLOOR, FLOOR.MATH, POWER, SQRT, PI, LOG10
- SMALL, LARGE, RANK, RANK.EQ, RANK.AVG, STDEV, STDEV.S, STDEV.P, VAR, VAR.S, VAR.P, PERCENTILE, PERCENTILE.INC, PERCENTILE.EXC, QUARTILE, QUARTILE.INC, QUARTILE.EXC
- TRIM, CLEAN, PROPER, TEXT, EXACT
- DAYS, DAYS360, EDATE, EOMONTH, WEEKDAY, WEEKNUM, NETWORKDAYS, NETWORKDAYS.INTL, WORKDAY, WORKDAY.INTL
- PMT, PV, FV, NPV, IRR, RATE, NPER, IPMT, PPMT

For a lookup that may fail, store the result of Application.Match or Application.VLookup in a Variant and check IsError before using it. A failed WorksheetFunction lookup stops the preview. Text arguments are passed as data. This feature provides no general Application object, COM integration or external execution.

Calls use the active worksheet’s calculated snapshot and values already written by the preview. Apply new formulas before reading their results. The existing preview budget applies to calls, copied ranges and arrays. Use matching dimensions for array writes. Save an Omega project to keep the source. Standard XLSX export carries the results.

Run `node tests/macroNavigation.mjs` for calculation and interpreter checks. The desktop suite also imports the example, inspects the last page of a 63-cell preview, discards it and checks the example outputs in the exported workbook.

## Offline spelling in Writer, Sheets and Slides 0.137

Select **Review → Spelling**, choose English, French or Spanish and press **Start checking**. Each suggestion shows the surrounding text and its location. Choose a suggestion or enter a single replacement word. **Change** handles the current occurrence. **Change all remaining** also handles subsequent exact matches with the same capitalization. **Ignore once** and **Ignore all** leave the text unchanged.

Select the pending count to inspect corrections and remove individual changes. Choose **Apply changes** to commit the batch in one undo step. **Cancel** discards the batch. The ribbon dialog continues past the 16-word batch shown in Writer’s quick review panel.

- Writer checks the document body, including text split across formatting runs, headings and tables.
- Sheets checks editable text on the active sheet. Formulas, validation cells, table headings, locked cells and generated report sheets are excluded.
- Slides checks text objects and speaker notes throughout the presentation.

Dictionaries are bundled with the app. This check covers Latin-script words of 2–80 characters. A word can be valid even if it has no dictionary entry. Use the context to review unfamiliar names and terms. The spelling dialog does not perform grammar analysis.

## Linked PivotTable dashboards in Sheets 0.136

Choose **Formulas → Lookup → GETPIVOTDATA** on a separate dashboard sheet. For a PivotTable named Pivot 1 with Job on rows, Press on columns and Sum of Copies as the value, enter a job name in B1 and use

```excel
=GETPIVOTDATA("Copies",'Pivot 1'!$A$1,"Job",B1,"Press","Digital")
```

Change B1 to choose another job. After changing orders, use **Refresh pivot** on Pivot 1. The formula follows the visible data after sorting or filtering. It reads the last saved report until refresh. Use the full caption such as "Sum of Copies" if the same source field has multiple calculations. Omit a field only when the corresponding total is visible. Missing items, ambiguous matches and invalid anchors return #REF!.

**XLSX with Omega reports** keeps the Omega report link for Sheets. For Excel, refresh the pivot first and use **XLSX + native PivotTables**. Direct sheet-qualified anchors with a quoted measure or a field name in a cell are redirected to the new Excel Pivot sheet. When reopened in Omega, those references read the saved native view. Plain XLSX omits report definitions and cannot keep these links working.

Supported layouts use one row field, an optional column field, a single-cell anchor and up to eight measures across columns. The native reader supports tabular layouts with adjacent measures. Hierarchies, OLAP queries, calculated members, grouped secondary rows and references to ranges of PivotTables are outside this scope.

## Sampling, engineering and Japanese text in Sheets 0.135

Under **Formulas → Math**, choose **RANDARRAY**. With 4 in A1, enter `=RANDARRAY(A1,2,1,100,TRUE)` in B1 to draw eight whole numbers in B1:C4. Enter `=SUM(B1#)` in E1 to follow the sample as it changes. Keep the output area clear. Recalculation, reopening and export can generate new draws. To keep a sample, copy its values. The limit is 100,000 output cells per call. Whole-number bounds must fit the safe integer range.

`=ERFC.PRECISE(8)` returns approximately 1.12243 × 10⁻²⁹. Use ERFC.PRECISE directly for small upper tails because subtracting ERF.PRECISE from 1 can lose the result. Formulas accept uppercase scientific notation such as `1E-20`.

Under **Formulas → Text**, `=ASC("ＡＢＣ　ガパ")` gives `ABC ｶﾞﾊﾟ`. DBCS and JIS widen ASCII, spaces and halfwidth Japanese kana. The conversion uses a fixed Japanese mapping across Windows locales. It does not emulate every regional code page.

Run `node tests/precise.mjs` for numerical, text and recalculation checks. The desktop suite also edits, exports and reopens an XLSX sampling sheet.

## Library backups 0.134

Save your work, then choose **Home → Backup & restore**. Select projects and personal templates, optionally include version history and save the .omegabackup file to a separate drive. Choose **Open backup to restore** to preview the contents and restore selected copies. Existing projects stay in place even if you restore the same backup twice.

Each file can hold up to 128 MiB. Backups are unencrypted. A checksum detects accidental damage. Only restore files you trust. Keep original Office files and app settings separately. See the [recovery drill and 15-area review](docs/Progress-0.134.md).

## Morph in Slides 0.133

Duplicate a slide, move or resize an object on the copy, then choose **Transitions → Morph → Preview**. The destination slide controls the duration. Under **Effect options**, choose Objects, Words or Characters. For a word swap, try “Paper and Ink” on the first slide and “Ink and Paper” on the second.

When several objects look alike, select one and set **Review → Object name** to a unique name beginning with two exclamation marks, such as `!!press`. Give its counterpart on the next slide the same name. Slides matches names within the same object type before comparing content and layer order. Use one occurrence of each name per slide.

PPTX export includes the PowerPoint Morph option, duration, advance settings and a fade fallback for older viewers. The older Move effect keeps its original behavior. Omega playback approximates PowerPoint. It matches text within paired boxes and uses whole objects for rotated or flipped text, long passages or text beyond a 600-segment budget per transition. Fonts, complex scripts, media and changing shapes can render differently. Reduced motion skips the animation.

## DAX report filters in Sheets 0.132

For a report based on Orders, group by Product, split by Region and filter Stage to Paid. Enter these measures in **Data → Edit data model**.

```text
Net = SUM(Orders[Sales])
Product total = CALCULATE([Net], ALLEXCEPT(Orders, Orders[Product]))
Paid total = CALCULATE([Net], ALLSELECTED())
All orders = CALCULATE([Net], REMOVEFILTERS())
```

Net shows paid sales in the current product and region. Product total includes all regions and stages for the current product. Paid total keeps the report selection across all rows and columns. All orders ignores the selection too. For a paid product total, keep both Product and Stage with `ALLEXCEPT(Orders, [Product], [Stage])`.

In CALCULATE and CALCULATETABLE, ALL, ALLSELECTED and REMOVEFILTERS accept zero arguments, a source table or multiple source columns. Use ISFILTERED to test a direct filter and ISCROSSFILTERED to include filters from another field or linked report axis. These checks use report axes, the report selection and direct calculation filters. Arbitrary iterator contexts, multiple independent slicers and full Power Pivot relationship semantics are outside this implementation.

Choose **XLSX with Omega reports** to preserve the definitions for refresh in Sheets. Excel sees worksheet values. These measures do not create an Excel binary data model.

## VBA dictionaries in Sheets 0.131

On a blank sheet, open **Formulas → VBA worksheet macros → Import VBA source** and select [ProductTotals.bas](docs/ProductTotals.bas). Choose **Preview macro** to check five proposed writes. **Apply macro** puts Cards, 200, Posters, 250 and the distinct product count of 2 in O17:O21. The example combines two orders with different capitalization.

Declare `Dim jobs As New Scripting.Dictionary` or use `Set jobs = CreateObject("Scripting.Dictionary")`. Sheets recognizes this literal as a local dictionary constructor. It never loads a COM server. Entries exist only during the current macro run. Set CompareMode before adding keys. Binary comparison is the default. Use vbTextCompare for case-insensitive text, or vbUseCompareOption to follow Option Compare.

Use Add, Exists, Item, Key, Count, Remove and RemoveAll. Assigning `jobs(key) = amount` creates or updates an entry. Reading a missing item creates an empty entry, so use Exists for a lookup without side effects. Keys and Items return zero-based snapshots. For Each over the dictionary visits keys in insertion order. You may update existing values during iteration. Use a Keys snapshot when adding, renaming or removing keys.

The interpreter accepts scalar keys and values. Numeric and string keys remain distinct. Text comparison uses lowercase matching and can differ from Windows locale rules. Array or object items, external components and automatic workbook events are unsupported. Duplicate keys and invalid operations stop preview without applying worksheet changes. The existing 25,000-operation budget applies.

## Nested subtotals in Sheets 0.130

For a press log with product line, format, plant, shift and copies in columns A through E, put headings in row 3 and data in rows 4 through 8. Leave room for the results to expand.

- `=GROUPBY(A3:B8,E3:E8,SUM,3,-2)` shows the grand total first and each line subtotal above its formats.
- `=PIVOTBY(A3:B8,C3:D8,E3:E8,SUM,3,2,1,2,1)` shows formats within lines and shifts within plants. The first 2 adds row subtotals below each line. The second 2 adds column subtotals to the right of each plant.

Use depth 2 or -2 on an axis with at least two fields. Subtotals use all matching source records, so an average gives each record equal weight. Sheets repeats parent labels and marks each subtotal with Total in the next field. The layout and labels can differ from Excel. One signed field index controls sorting on each axis. For example, -2 reverses the order of the second field within each parent. Hierarchies support up to 32 fields per axis and require a hierarchical field relationship.

## Live summaries in Sheets 0.129

With product names in column A, shifts in B, copies in C and headings in row 2, enter either formula in an empty area.

- `=GROUPBY(A2:A7,C2:C7,SUM,3,1,-2)` lists products by total copies, largest first.
- `=PIVOTBY(A2:A7,B2:B7,C2:C7,SUM,3)` shows a column for each shift, with row and column totals.
- `=GROUPBY(A3:A7,C3:C7,AVERAGE,0,0,1,C3:C7>100)` averages only runs over 100 copies.

Leave space for the result to grow. If the formula starts in E2, `=ROWS(E2#)` counts all its output rows, including any headings and total. XLSX export includes cached values and a single-argument LAMBDA for the summary function. Use a spreadsheet version that supports GROUPBY and PIVOTBY to recalculate these formulas elsewhere.

Supported functions include SUM, COUNT, COUNTA, AVERAGE, MEDIAN, MIN, MAX, PRODUCT, STDEV.S, STDEV.P, VAR.S and VAR.P. Use total depth 0 for none, 1 below or right, and -1 above or left. For explicit headers use 0 for none, 1 to skip source headings, 2 to generate labels or 3 to show source headings. Generated labels and automatic header detection can differ from Excel.

GROUPBY supports multiple row fields and value columns. PIVOTBY supports multiple row and column fields with one value column. Sorting by a GROUPBY value is available without nested subtotals. Lists of aggregators, relative percentages and custom aggregation expressions are outside this implementation. Each input range and output table is limited to 100,000 cells.

Run `node tests/groupBy.mjs` for calculation checks. The desktop suite also imports, edits, saves and reopens a dispatch report.

## Section page counts in Writer 0.128

Open **Word tools → Pagination** and enable **Include section page count**. A three-page chapter that restarts at 1 shows 1 / 3 on its opening page. Enable **Include page count** as well to show the document total, for example 1 / 3 · 6 total. The page label follows the numbering format and restart settings. Section and document lengths count physical pages.

First and even pages have separate settings. In **Word tools → Sections**, unlink a footer to give it its own settings. Linked footers recalculate the count in each new section. Writer reads and writes live PAGE, SECTIONPAGES and NUMPAGES fields in DOCX. The editor normalizes field order and separators.

In the Windows app, choose **Export → PDF** to use your regular paper sizes and margins. Writer measures the pages locally and prints again with the chapter totals. If the document changes during measurement or Writer cannot identify a section boundary, it stops before saving. Wait for images and fonts to load, then retry or use **Book layout → Export book PDF**.

Use page-starting sections for independent counts. Standard desktop PDF export treats continuous sections as part of the current chapter. Browser and system print dialogs omit section totals. When a continuous section shares a physical page, Book layout assigns that page to the section that started it. Booklet padding added for printing does not change the document total.

## First pages of chapters in Writer 0.126

For the cover, choose **Word tools → Pagination → Different first page**. You can show the opening page number and total page count. For later chapters, open **Word tools → Sections**, expand the section’s headers and footers and enable **Different first page**. Clear **Link to previous** on the first header or first footer to give the chapter its own text. Leave an unlinked field empty to suppress inherited text.

First-page links follow the preceding first-page parts, even through a section where the option is off. Opening text takes precedence over even-page text. The next page returns to the usual odd or even header. A hidden page number still counts.

DOCX saves each section’s title-page setting and header and footer references. **Book layout** shows independent numbering and totals on the opening pages. For standard PDF printing use page-starting section breaks. First-page number visibility changes in later chapters depend on an explicit number restart, and a separate page-count setting may follow the regular footer. Use Book layout for those cases. Continuous sections that share a page and rich header artwork remain limited.

## Group multiple pivot values by column in 0.125

In Sheets, open **Pivot table** and choose Product for Row, Press for Column and Sales for Value. Choose Average, then **Add value** and select Copies and Sum. Digital and Offset each get two columns. The grand average for each press uses that press's individual sales. **Largest** ranks each product using the first calculation across all presses.

Use **XLSX with Omega reports** to keep slicers and percentages. Row, column and grand percentages each use the matching value field. For example, 80 digital copies out of 100 books is 80% of the row even when a neighboring column shows sales.

For supported unfiltered reports, **XLSX + native PivotTables** adds a separate view with category and value headers. **Copy pivot** can import one category field with up to eight calculations. The editable copy groups the values under each category in source order. Multiple category levels, custom layout and calculated Excel measures remain unsupported.

## Compare several pivot values in 0.124

In Sheets, choose **Pivot table**, pick a row field and leave **Column** set to **None**. Choose **Value** and **Calculate**, then **Add value** to compare up to eight calculations side by side. For example, compare Sum of Sales, Average of Sales, Sum of Copies and Count of Sales per product. **Largest** sorts by the first value. Grand averages use the contributing records, so groups of different sizes have the right weight.

**Edit pivot** changes the field or calculation for each extra column. All values share the same source rows and slicers. Percentage denominators are calculated separately for each value.

**XLSX with Omega reports** preserves these settings. For native export choose **XLSX + native PivotTables** with one ungrouped row field, no active slicers and numeric measures using Sum, Average, Count, Min, Max or Product. **Copy pivot** can also read those calculations from a supported worksheet PivotTable with Excel Values on either axis. The editable copy places values in columns.

## Named sources and PivotTable report filters in 0.123

Choose **Copy pivot** on a sheet with a supported native PivotTable. Sheets can now resolve Excel tables and workbook names referring directly to a single absolute range. For example, a table in C3:F10 with a totals row becomes a summary over C3:F9. The copy uses row 3 as its header, and the field picker and slicers show columns C through F. The totals row stays out of the calculation.

- Single and multiple report filter selections become Omega slicer selections. Use **Slicers** to inspect them. Clear a selection only if the excluded records should be counted.
- **XLSX with Omega reports** retains the copy's range and selections. For an unfiltered summary, **XLSX + native PivotTables** uses that range for the new cache. The copy keeps fixed coordinates. If the table grows, check **Edit pivot → Last row** before refreshing.
- Dynamic or sheet-local names, formulas as sources, external workbooks and unsupported filter types remain outside this importer. Missing or ambiguous source names leave the original saved cells available. The source lookup checks up to 256 table definitions.

## Copy native Excel PivotTables in 0.122

Open a workbook in Sheets and select a tab containing a native PivotTable. Choose **Copy pivot** beside the formula bar and select the report by name, source and calculation. Omega reads the current source cells and builds an editable summary on a new tab. Use **Edit pivot**, **Slicers** and **Refresh pivot** there. Save an Omega project or choose **XLSX with Omega reports** to retain this editable copy.

- Supported inputs use a worksheet range with a single header row, one row field, an optional column field and up to eight calculations on distinct or shared numeric value fields. Sum, Average, Count, Min, Max and Product are supported. Check source headings before copying.
- Manual item exclusions become slicer selections of up to 500 visible values per field. New categories may need to be selected manually. Date-only labels from supported date caches use YYYY-MM-DD. Layout, custom sorting, blank handling and totals may differ from Excel.
- The original PivotTable tab remains a snapshot. Copying does not update an Excel cache in place. External sources, grouped fields, calculated measures, Power Pivot models and broken links are outside this importer. Keep the original file. Standard XLSX export writes saved cells only.
- The importer checks up to 64 tables with up to 100 source fields and 250,000 cells per range. It reads internal definition parts up to 2 MiB each and 8 MiB combined.

## Export native PivotTables in 0.121

In Sheets, refresh your Omega summaries and choose **Export → XLSX + native PivotTables**. This creates an additional sheet for each pivot with an Excel PivotTable, worksheet source reference and cached records. The new views use current source values. Original tabs stay in place so existing formulas still point to the same cells. The export also includes Omega report settings.

- Use unique text headings starting at A1, one text row field, an optional separate text column field and up to eight numeric calculations. Choose Sum, Average, Count, Min, Max or Product.
- For date groups, secondary fields or active slicers, use **XLSX with Omega reports**. The native export stops if a pivot is unsupported. Clearing slicers includes previously excluded records.
- The cache includes all columns under the headings, including unused fields. Review the source before sharing. Limits are 100 columns per source, 250,000 combined source cells and 8 million characters of data across caches.
- Sheets opens native PivotTable sheets as saved cells. Edit the original Omega summary to change its settings. Export from the original project to avoid adding another set of static copies. These are worksheet pivots and do not create a Power Pivot data model.

## Reopen and edit pivot summaries in 0.120

In Sheets, put headings in row 1 and select **Pivot table**. Pick the fields, calculation and last source row. Use **Slicers** on the result to narrow the selection. Choose **Export → XLSX with Omega reports** to keep the settings with the visible cells. This option includes slicer values in the workbook.

Reopen the workbook in Omega Sheets. After changing source cells, select the summary tab and choose **Refresh pivot**. Use **Edit pivot** to extend the last row, change the grouping or switch calculations. Both commands rebuild the output sheet, so keep manual notes on another sheet. For summaries based on other pivots, refresh the source first.

Other spreadsheet apps see the saved results as cells. The settings use Omega custom XML, which other apps may remove when saving. This does not create native Excel PivotTables. Standard **XLSX** exports omit the settings. Invalid definitions are skipped on import and the saved cells remain available.

## Save worksheet edits with the original Power Pivot model in 0.119

Use **Open** to load a trusted XLSX or XLSM workbook with an embedded Power Pivot model. Edit an existing number or plain text value in the Sheets grid. Choose **Export → Power Pivot copy**, review the original and new values, then select **Save Power Pivot copy**. The suggested filename ends in “ - Edited”. Keep your original file.

The copy starts from the original workbook and changes the listed cell values. It requests formula recalculation on opening. Embedded model data, VBA projects, external links and PivotTables stay in the package. Macros are never run by this workflow but may run in another application. Stored model and PivotTable results can be stale. This command does not write new VertiPaq data or refresh connections.

- Replace text with text or numbers with numbers. Changes to formulas, new cells, cleared values, unsupported cell types or protected sheets block the copy. Restore the affected values first.
- Keep worksheet names, order and count unchanged. Formatting edits, new objects and Omega report changes are excluded. Save a separate Omega project to keep those edits.
- Use this command before closing the original tab. The original package is held in memory only. Autosave and standard XLSX exports omit the embedded model. For a new editing session, open the original workbook again.
- The copy editor accepts up to 64 MB compressed, 160 MB expanded and 5,000 package entries. It declines digitally signed packages.

Choose **Import Power Pivot** on Home to analyze stored tables and measures offline. That workflow creates a separate snapshot.

## Chapter headers and footers in Writer 0.118

Open **Word tools → Sections** and expand **Section 2 headers and footers** under an existing break. Clear **Link to previous** beside the part you want to customize. The text starts as a copy of the preceding section. Clear the text to leave that part blank, or enter a new chapter label. Turn the link back on to inherit subsequent edits from the preceding section.

Headers and footers link separately. With **Different odd and even pages** enabled in Pagination, each side has independent links. An unlinked footer can show its own page numbers and document page count. Check **Book layout** or export a PDF to inspect the result. DOCX export omits linked references so Word can follow the preceding section, and saves explicit blank parts for intentional gaps.

Use page-starting breaks for predictable printed results. Writer supports plain running text and simple page fields. Rich designs and running text changes partway through a page remain limited.

## Facing pages in Writer 0.117

Open **Word tools → Pagination** and enable **Different odd and even pages**. Use the regular Header and Footer fields for odd pages. Enter separate text for even pages and choose whether to show numbers and the document page count there. The even-page controls initially copy the regular settings. Turning the option off and on keeps your edits in the open document.

Enable **Different first page** for a cover with its own text and no number. In Book layout, check the facing pages before printing. Numbering can restart at a section break while the total still counts physical pages in the document. For example, a four-page document with a restart at 7 on page three can display 7 / 4.

DOCX export uses Word’s even and odd page setting, header and footer parts, and live PAGE and NUMPAGES fields. For chapter openings, see the section controls in 0.126. Rich header artwork, complex field placement and exact Word pagination remain limited.

## Investment and loan reports in Omega Office 0.116

In Sheets, create a source named **Flows** with columns **Day**, **Project** and **Amount**. Enter investments as negative amounts and receipts as positive amounts. Use date serials or ISO dates without times. In **Data → Data model**, group by Project and enter these measures.

```text
Return pct = ROUND(100 * XIRR(Flows, [Amount], [Day], 0.1, BLANK()), 2)
NPV at 10 pct = ROUND(XNPV(Flows, [Amount], [Day], 0.1), 2)
```

For a 10,000 investment on 1 January 2025 and receipts of 5,500 and 6,050 on the next two anniversaries, the annualized return is 10% and the present value net of investment is zero. The total row recalculates over all cash flows. Use **XLSX with Omega reports** to retain editable report definitions in Omega. Other readers see the saved worksheet values.

XNPV discounts to the earliest transaction using a 365-day year. The evaluator skips blank amounts and combines same-day payments. XIRR needs both positive and negative net flows on different dates. Cash flows with multiple sign changes can have multiple solutions. The guess guides the search, and the optional final argument supplies a fallback when no solution is found.

For loans, use **NPER** to estimate the number of payments, **IPMT** and **PPMT** to split a payment, and **CUMIPMT** and **CUMPRINC** to total a period range. Use matching rates and periods, such as `IPMT(0.12/12, 1, 36, 5000)` for the first month’s interest. Payment timing is 0 for end or 1 for beginning. **EFFECT** and **NOMINAL** convert between effective and nominal annual rates.

## VBA collections in Omega Office 0.115

On a blank sheet, open **Formulas → VBA worksheet macros → Import VBA source** and choose [JobCollection.bas](docs/JobCollection.bas). Select **Preview macro** to review six writes. **Apply macro** fills O9:O14 with a queue heading, three jobs in priority order, the job count and the priority job.

Use `Dim jobs As New Collection` or `Set jobs = New Collection`. Add items with optional keys, insert with Before or After and retrieve by one-based position or case-insensitive key. For example, after `jobs.Add "Booklets", "books"`, use `jobs.Add "Rush cards", "rush", Before:="books"`. Both `jobs(1)` and `jobs.Item("RUSH")` return Rush cards. Remove by position or key. Collection references work with With, For Each and procedure parameters.

Collections exist for one run. Duplicate keys, missing lookups and changes to a collection during its own For Each loop stop the preview. The worksheet stays unchanged. Each run shares a 25,000-operation budget, including key searches and item shifts. Use a separate loop to remove items after enumeration. This subset does not load external COM objects or run workbook events.

## Trimming imported data in Omega Office 0.114

In Sheets, put job names and quantities in B4:C6. Enter `=TRIMRANGE(A3:D12)` in F3 to display just the occupied rectangle. Enter `=SUM(F3#)` in J3 to total the quantities. Add a new job in B7:C7 and both results update.

Use `=A3.:D12` for leading blanks, `=A3:.D12` for trailing blanks or `=A3.:.D12` for both. For independent row and column controls use `=TRIMRANGE(A3:D12,3,0)` to trim both ends of the rows and keep every column. The modes are 0 for neither end, 1 for leading, 2 for trailing and 3 for both.

Sheets exports these operators as Excel TRIMRANGE formulas. Recalculation in Excel requires a version supporting that function. Omega returns a value array, displays interior empty cells as zero and reports `#VALUE!` for an empty trimmed result or more than 100,000 evaluated input cells. Whole-column references use the worksheet’s populated extent.

## Slide transitions in Omega Office 0.113

Select a slide and open **Transitions**. Use the gallery arrows to browse effects. Try **Cube**, choose **Up**, then select **Preview**. Use **Apply to all** to repeat the transition across your deck. Reduced motion disables animated previews without changing the saved presentation.

Slides now reads and writes 19 additional PowerPoint 2010 effects, including Reveal, Ripple, Glitter and Fly Through. PPTX files include a fade for readers that only support older transitions. Local previews approximate the effects. PowerPoint may render motion, textures and 3D perspective differently. Slide transitions are separate from the Video editor’s Ken Burns motion.

## Inventory and financial snapshots in Omega Office 0.112

In Sheets, open **Data → Data model** and choose a source with snapshot dates, warehouse names and quantities. Group by warehouse and filter to a reporting date. For a table named Stock with Day and Reams columns, try these measures.

```text
Stock level = SUM(Stock[Reams])
Month open = OPENINGBALANCEMONTH([Stock level], Stock[Day])
Month close = CLOSINGBALANCEMONTH([Stock level], Stock[Day])
Change = [Month close] - [Month open]
Fiscal close = CLOSINGBALANCEYEAR([Stock level], Stock[Day],, "3/31")
```

Opening balances use the last day before the first visible period. Closing balances use the last day of the last visible period. Month, quarter and year variants are available. Use a date column with ISO dates or Excel serial numbers. If several rows share a boundary date, SUM counts all matching rows. A missing snapshot gives a blank SUM. For a transaction ledger, calculate the running balance separately before treating the figures as snapshots.

FIRSTDATE and LASTDATE select visible dates. STARTOFMONTH, ENDOFMONTH, STARTOFQUARTER, ENDOFQUARTER, STARTOFYEAR and ENDOFYEAR select calendar boundaries. Use them as CALCULATE filters or as single dates. The yearly functions, PREVIOUSYEAR and NEXTYEAR accept a fiscal year end in month/day form. Report export stores editable definitions in **XLSX with Omega reports** and writes the results as ordinary cells. These definitions are specific to Omega and do not create a native Power Pivot model.

## VBA procedure arguments in Omega Office 0.111

On a blank worksheet, open **Formulas → VBA worksheet macros → Import VBA source**, choose [PrintQuote.bas](docs/PrintQuote.bas) and select **Preview macro**. Review the four proposed writes before choosing **Apply macro**. The example writes a quote for flyers in O4:O7. The price in O6 is 515 for 250 copies at 2 each, less a discount of 25, plus three charges of 20, 15 and 5. The second calculation in O7 uses a rate of 3 with no discount and returns 300.

Local procedures support positional and named arguments, including omitted positions such as `PrintCost(250, , 25)`. Use `IsMissing` to distinguish an omitted optional Variant from an explicit zero. Literal defaults may be numbers, strings, booleans, dates or Nothing for a Range. A direct variable passed ByRef receives changes even when arguments are given out of order. Parentheses around a scalar argument pass its evaluated value. Subs can be called with `Call WriteQuote(amount:=total, job:="Flyers")` or `WriteQuote amount:=total, job:="Flyers"`.

A trailing `ParamArray charges() As Variant` collects positional values with a zero lower bound, including under Option Base 1. Keep ParamArray separate from optional parameters and named calls. The interpreter supports one selected source module, a parameterless entry Sub, up to 60 declared parameters per procedure and the existing preview limits. Full VBA type coercion, COM, events and external access remain unsupported.

## Referencing expanding ranges in Omega Office 0.110

Enter `3` in B2, then enter `=SEQUENCE(B2,1,100,100)` in B5. The three runs occupy B5:B7. Use `=B5#*2` in C5 to calculate the number of sheets for each run and `=SUM(C5#)` in E5 to total them. Changing B2 to 4 extends both ranges and updates the total from 1,200 to 2,000.

The `#` suffix follows the formula at the top left of the result. A reference such as `=SUM('Press runs'!$B$5#)` works across sheets in the same workbook. Sheets converts these references to Excel’s `_xlfn.ANCHORARRAY` syntax on XLSX export and restores the editable notation on import. Quoted text such as `"B5#"` stays literal.

Use a cell address within the workbook. References to ordinary input cells or blocked arrays return `#REF!`. External workbooks and spill references based on defined names are unsupported. The existing output-size and refresh limits apply. Run `node tests/spillReferences.mjs` for the focused regression tests.

## Resizing spreadsheet results in Omega Office 0.109

Sheets measures the final result of formulas containing TEXTSPLIT, UNIQUE, FILTER or SEQUENCE. For example, enter `Tags:Kraft:40/Labels:Gloss:80` in A1 and `=CHOOSECOLS(TEXTSPLIT(A1,":","/"),1,3)` in B1. Only the job and quantity fill B1:C2. D1 stays available for your notes.

Use `=TRANSPOSE(SEQUENCE(A5,1,101))` to make a horizontal strip of label numbers starting at 101. Put a positive whole number in A5 and change it to resize the strip. A nonempty cell in the way produces `#SPILL!` and keeps its contents. Reduce the count or clear the obstruction to continue.

These calculations use a 100,000-cell output limit. Complex chains of dynamic references may reach the 16-pass refresh limit. The checks in `tests/variableArrays.mjs` cover eleven combinations with TEXTSPLIT, changes in output size and dependent totals.

## Split text into rows and columns in Omega Office 0.108

In Sheets, put `Tags:Kraft:40/Labels:Gloss:80:Flat` in A1. Enter `=TEXTSPLIT(A1,":","/",FALSE,0,"Loose")` in B1. Each slash starts a row and each colon starts a column. The first row ends with “Loose” because the first order has no packing instruction.

You can also use multiple separators, ignore empty fields and choose case-insensitive matching. Leave the output cells empty. If an entry blocks the result, move it and Sheets recalculates. XLSX export retains the formula and its calculated cells.

Some nested array combinations may still differ from Excel. The calculation accepts up to 32,767 input characters, 128 delimiters per axis, 4,096 characters per escaped delimiter pattern and 100,000 output cells. Run `node tests/textSplit.mjs` for focused calculation checks.

## Writer table pagination in Omega Office 0.107

Select the last heading row and choose **Table tools → Repeat through this row**. Writer repeats all rows from the top through your selection. Leave at least one body row and include the full height of any merged header cells. Choose **Clear repeating headers** to undo the setting.

Book layout moves a kept row to a fresh page when necessary. If the text still exceeds a full page, Writer continues it across pages and flags the exception in preflight. DOCX export keeps the original row and its keep setting. Writer preserves imported exact and minimum row heights in DOCX. On screen both act as minimum heights so content stays visible.

## Optional arguments and recursion in Omega Office 0.106

In Sheets, use **Formulas → Workbook functions** to add either of these examples.

| Name | Definition | Example |
| --- | --- | --- |
| UnitCost | `=LAMBDA(qty,rate,qty*IF(ISOMITTED(rate),5,rate))` | `=UnitCost(10,)` returns 50. `=UnitCost(10,0)` returns 0. |
| PackingCost | `=LAMBDA(qty,IF(qty<=0,0,50+PackingCost(qty-50)))` | `=PackingCost(125)` returns 150 for three bundles of up to 50 units. |

Keep the comma for an omitted argument. ISOMITTED tests the parameter itself. A supplied blank cell, empty string, FALSE or zero counts as a supplied argument. Leaving out a required argument position can return a value error.

The offline evaluator supports direct recursion in named scalar functions with an IF stopping condition. Each outer invocation allows up to 48 active calls and 4,096 total calls. Exceeding either bound returns a numeric error. Use ordinary arithmetic for large orders, for example `=ROUNDUP(A1/50,0)*50` for positive quantities. Mutual recursion and recursive array results are outside this release.

## Worksheet functions in Omega Office 0.105

In **Sheets → Formulas → Workbook functions**, choose **Workbook** or **Worksheet** in the Scope list. A worksheet definition takes precedence on that tab. A workbook function continues to use its workbook definitions when called from another scope. Deleting a worksheet override restores the workbook definition for unqualified calls.

For example, define `TierPrice` as `=LAMBDA(n,n*2)` for the workbook and `=LAMBDA(n,n*4)` for a sheet named Special rates. With 20 in A1, `=TierPrice(A1)` returns 40 on Orders and 80 on Special rates. Use `='Special rates'!TierPrice(A1)` to select the local function from Orders. You can also use `=MAP(A1:A2,'Special rates'!TierPrice)`.

XLSX export writes each local name against the current tab order. Renaming a sheet updates explicit references in formulas and definitions. Keep cell references inside definitions explicitly qualified when they must use a fixed sheet. Pass caller-specific values as arguments. Each scope supports up to 256 functions with a total import and editor limit of 4,096 functions.

## Workbook functions in Omega Office 0.104

Open **Sheets → Formulas → Workbook functions**. Enter `LineTotal` as the name and `=LAMBDA(qty,rate,qty*rate)` as the definition. Choose **Add function**. On any worksheet, `=LineTotal(10,4)` returns 40. To price multiple lines at once, enter `=MAP(A1:A5,B1:B5,LineTotal)` with room below for the results.

Use **Manage function** to update a definition or confirm deletion. Changes recalculate callers across sheets. Deleting a function breaks cells that call it. Save as XLSX to retain workbook-level LAMBDA names alongside named ranges. For fixed references use an explicit worksheet and absolute address, such as `Rates!$A$1`. Rename worksheet updates explicit sheet references in definitions. Check references after moving, inserting or deleting rows and columns.

This release supports up to 256 workbook functions of up to 8,192 characters each. Invalid or oversized definitions can be omitted with an import warning. These functions use the offline formula evaluator and do not run VBA.

## Array formulas in Omega Office 0.103

Choose **Formulas → Logical** in Sheets. With quantities in A1:A2 and unit prices in B1:B2, enter these formulas in separate unused columns. Leave room below and to the right for results.

| Formula | What it calculates |
| --- | --- |
| `=MAP(A1:A2,B1:B2,LAMBDA(qty,rate,qty*rate))` | Each line amount |
| `=BYROW(A1:B2,LAMBDA(line,PRODUCT(line)))` | Product of the two numbers in each row |
| `=BYCOL(A1:B2,LAMBDA(group,MAX(group)))` | Largest value in each column |
| `=SCAN(0,A1:A2,LAMBDA(acc,n,acc+n))` | Running quantities |
| `=REDUCE(0,A1:A2,LAMBDA(acc,n,acc+n))` | Total quantity |
| `=MAKEARRAY(2,3,LAMBDA(ri,ci,ri*ci))` | A two-row multiplication table |

The helpers accept inline or LET-bound LAMBDA functions. Each invocation must return a single value. MAP requires equal-sized inputs. MAKEARRAY requires positive integer constants for dimensions, including constants bound through LET. The calculation budget is 100,000 input elements or generated positions per outer helper call, shared with nested calls. Unsupported dimensions, arguments and oversized calculations may return errors. An XLSX round trip retains the Excel formulas and supported array ranges.

## Local formulas in Omega Office 0.102

In Sheets, choose **Formulas → Logical** or enter a formula directly. For a quantity in A1 and a unit price in B1, try these examples.

| Formula | Result when A1 is 50 and B1 is 12 |
| --- | --- |
| `=LET(qty,A1,rate,B1,qty*rate)` | 600 |
| `=LAMBDA(cost,ROUND(cost*1.12,2))(A1*B1)` | 672 |
| `=LET(fee,LAMBDA(n,n*2),fee(A1)+fee(B1))` | 124 |

Local names can refer to earlier bindings. Nested functions capture the names visible where they were defined. XLSX export retains formulas, calculated values and supported spill ranges. Reopening a workbook recalculates these examples offline.

The evaluator expands expressions with limits on depth, calls and total size. It supports directly invoked and LET-bound functions with required arguments. Bindings containing RAND, RANDBETWEEN, RANDARRAY or NOW return a value error because repeated evaluation could give inconsistent results.

## Rehearsal and hidden slides in Omega Office 0.101

In Slides, choose **Slide Show → Hide slide** to keep an appendix in the file while skipping it during forward, backward and timed playback. A crossed-out number identifies hidden slides. **From current slide** can still show a hidden slide directly. Choose **Unhide slide** to restore it to the sequence.

**Rehearse** starts at the first visible slide. Advance with the right arrow or Next. Press P to pause or resume the timer. Retry restarts the current slide. Review the times at the end and choose **Save timings** or **Discard**. Escape cancels. Saving enables timed playback and leaves hidden slide timings unchanged. PPTX exports preserve visibility and advance times. Rehearsal stores slide durations from 0.1 to 3,600 seconds, rounded to tenths. Click-triggered effects still require clicks. Pausing the timer does not pause media.

## Reusable templates in Omega Office 0.100

Open **Templates** in the sidebar. Search by name or filter the 23 starters by editor. Every starter opens as a separate project. For example, open **Sheets → Invoice** and change B2 from 250 to 300. The total in D12 changes from 11,330 to 12,930. The five new presentation starters include speaker notes and the five video starters have editable motion and timing.

To reuse your own work, choose **Export → Save as template**, give the copy a name and open it later from **Templates → Personal**. The snapshot includes the current content, including personal data and embedded media. Remove sensitive details before saving a blank form. Editing a project leaves the template unchanged. Deleting a template leaves its projects intact. Personal templates live in local app storage. Export an Omega project separately for backup or transfer.

## Autosave and recovery in Omega Office 0.99

Each project tracks its own local save. If a write fails, a warning stays on the tab and Home lists the affected projects. **Retry save** writes the current copy. If storage is still unavailable, export an Omega project to a different location before closing. The desktop app asks before leaving while saves are unfinished or failed. **Keep editing** is the default.

**Recover** opens the latest readable automatic checkpoint as a new project. If the newest checkpoint is missing or unreadable, Writer, Sheets, Slides and Video can try up to three earlier automatic copies. **Versions** lets you select named copies separately. A damaged version is left in place. Recovery checks the project structure and cannot detect every kind of data loss.

Checkpoints and local projects share the same device storage. Keep independent backups of important projects. A crash before a write finishes can still lose changes.

## VBA range searches in Sheets 0.98

In **Formulas → VBA worksheet macros**, import [FindJobs.bas](docs/FindJobs.bas). It counts cells beginning with PR- in N2:N50, regardless of case. Preview the two writes before applying them to O1 and O2. The macro checks for Nothing and stops when FindNext returns to the first matching address.

- Use Find with positional or named arguments. For example, `Set hit = jobs.Find(What:="PR-*", LookAt:=xlWhole, LookIn:=xlValues)`.
- Search by rows or columns, forward or backward. After must be one cell inside the range. The search starts beyond that cell and checks it last. FindNext and FindPrevious reuse the most recent criteria within the same preview.
- Use `?` for one character, `*` for any sequence and `~` to escape a wildcard. MatchCase selects case-sensitive matching. With no previous settings, Find searches formula text or constants by row for partial matches.
- xlValues searches calculated values before display formatting. Newly written formulas need to be applied before searching their results. MatchByte and SearchFormat are unsupported. Search work counts toward the macro limit. The standalone interpreter runs on the active sheet and never starts a macro on import.

## Linked report refresh and DAX lookups in Sheets 0.97

On a report sheet, open **Data → Edit data model**. Choose **Refresh all reports** when several reports draw from the same workbook. Confirming replaces the contents of each report sheet, including manual changes, using the current preview and the other saved definitions. All reports read the same source snapshot. If any report is protected or fails to calculate, none is replaced. **Refresh report** still updates just the current sheet.

- `LOOKUPVALUE(Teams[Name], Teams[ID], 12, "Unknown")` searches the full configured table. Add more column and value pairs before the optional fallback to match multiple keys. With no fallback, missing keys return blank and conflicting results raise an error. Matching rows that agree on the result return that value.
- `CONTAINS(Sales, Sales[Client], "Pat", Sales[Status], "Paid")` checks whether one visible row satisfies both conditions. Use `ALL(Sales)` to search beyond the report filters.

LOOKUPVALUE can search the source and its two configured lookup tables. CONTAINS works with source table expressions and single-column projections. Use **XLSX with Omega reports** to retain editable report definitions in Omega. Other spreadsheet programs can read the saved result cells. This export does not author native Power Pivot models.

## Section page numbers in Writer 0.96

Turn on **Page numbers** to print folios. In **Book layout**, choose the first page number and number style. In **Word tools → Sections**, choose a numbering style and leave **Restart numbering** blank to continue counting, or enter a new value from 0 to 32767. For example, use lowercase Roman numbers in an introduction, decimal numbers from 1 in the main text, and letters in an appendix.

The print and PDF paths honor these changes at page-starting sections. A total-pages field still reports the physical page count. DOCX export preserves a style change without adding a restart, and import discards cached PAGE and NUMPAGES results in default and even footers. Writer places its live numbers at the lower right in standard print layout. Complex field placement, independent footer designs for every section, mid-page numbering changes and exact Word line wrapping remain limited.

## Filtered summaries in Sheets 0.95

Choose **Formulas → Math → AGGREGATE**. For invoice values in B2 through B50, try these examples.

| Formula | Result |
| --- | --- |
| `=AGGREGATE(9,3,B2:B50)` | Sum visible amounts, skipping errors and nested summaries |
| `=AGGREGATE(12,3,B2:B50)` | Median with the same exclusions |
| `=AGGREGATE(14,7,B2:B50,2)` | Second-largest visible number, including nested results |
| `=AGGREGATE(15,6,B2:B50/(A2:A50="Paid"),1)` | Smallest paid amount, ignoring division errors |

The first argument selects one of Excel’s 19 operations. Codes 1–11 follow SUBTOTAL, 12 and 13 give median and mode, 14 and 15 give LARGE and SMALL, and 16–19 give inclusive and exclusive percentiles and quartiles. Codes 14–19 require a fourth argument for the rank, fraction or quartile.

The second argument is 0–7. Start at 0 to skip nested SUBTOTAL and AGGREGATE results or 4 to include them. Add 1 to skip manually hidden rows and 2 to skip errors. Direct references exclude filtered rows. Calculated arrays lose the source rows’ visibility and nesting information. Use direct references for filter-aware results. The summary scan is limited to five million cells per formula.

## Click-triggered exits in Slides 0.94

Select an object, choose an effect under **After entrance**, then set **Follow-up start** to a later click. **Hold (s)** measures the delay from that click. Leave the entrance at None and the click group at slide start for an object visible from the beginning. Use the arrow keys to present or rewind.

Slides reads and writes these groups in PPTX, including four directional wipes, horizontal and vertical splits, circle, diamond and box exits. An **After Previous** object waits for the preceding follow-up to finish. The editor supports one entrance and one follow-up per whole object. Unused click numbers can collapse on import. Paragraph builds, arbitrary effect chains and shape-specific triggers remain outside this model.

## Worksheet macro copy and fill in Sheets 0.93

In **Formulas → VBA worksheet macros**, preview the following procedure on a sheet with sales and costs in B and C and a second pair in F and G. Review the ten proposed changes before choosing **Apply macro**.

```vb
Sub Main()
  Range("D2").Formula = "=B2-C2"
  Range("D2:D6").FillDown
  Range("D2:D6").Copy Destination:=Range("H2")
End Sub
```

FillDown copies the top row through the range. FillUp, FillLeft and FillRight use the opposite edge from the direction of travel. Copy accepts a starting cell or a rectangle made of whole copies of the source. It snapshots overlapping ranges first. Relative A1 references move and absolute coordinates stay fixed. Rows(n), Columns(n), Formula and Formula2 reads also work, including two-dimensional formula arrays.

Copy transfers cell contents, number formats and direct cell styling on the active worksheet. It leaves destination validation rules in place. It does not transfer comments, objects, row sizes or column widths. Clipboard-only Copy, merged ranges, structured references and cross-sheet formulas are unsupported. Recalculation follows Apply. Invalid destinations and out-of-bounds formula references cancel the preview.

## Paragraph pagination in Writer 0.92

Place the caret in a paragraph or select several paragraphs. Open **Word tools → Pagination**. Set Keep with next, Keep lines together, Page break before, or Widow and orphan control. Mixed selections show which settings differ. On and Off apply directly to every selected paragraph. Reset returns that setting to the linked style or document default.

Use **Typography & styles → Linked styles** to set widow and orphan control on a paragraph style. Writer saves explicit Off overrides for inherited page breaks in DOCX. Book layout also respects an explicit Page break before Off on a first-level heading.

These controls improve Word interoperability. Page boundaries can still vary with fonts, line metrics, complex floats, tables and the printer.

## Direct DAX filters in Sheets 0.91

In **Data → Data model**, enter a measure per line. For a Sales worksheet with Amount, Status and Client columns, try these expressions.

```text
Revenue = SUM(Sales[Amount])
Paid = CALCULATE([Revenue], Sales[Status] = "Paid")
Within selection = CALCULATE([Revenue], KEEPFILTERS(Sales[Status] = "Paid"))
Key accounts = CALCULATE([Revenue], Sales[Client] IN {"Alex","Sam"})
Large orders = COUNTROWS(CALCULATETABLE(Sales, Sales[Amount] > AVERAGE(Sales[Amount])))
```

Paid replaces the current Status selection. Within selection intersects it with Paid. Independent groups and matrix columns still apply. IN also accepts a variable holding a list or a one-column projection. Text comparisons ignore case. Use **XLSX with Omega reports** to retain the definitions for refresh in Omega.

Direct filters use source columns. KEEPFILTERS currently accepts a comparison or a logical combination of comparisons. Nested direct filters can replace independent earlier conditions. Mixed table filters, multi-column tuple membership, related-table predicates and full DAX context transition remain limited. Omega report definitions are separate from native Power Pivot binary models.

## Ranked worksheet filters in Sheets 0.90

Choose **Data → Column filter → Rank**. Select Top or Bottom and enter 1–500 items or 1–100 percent. The preview shows how many numeric cells qualify and the cutoff. A Top 2 filter on 80, 40, 40 and 15 keeps three rows because both 40s qualify.

Percentages round down to a whole count with a minimum of one for a nonempty numeric column. Above average and Below average exclude values equal to the mean. Blank cells and text do not contribute. Each ranking uses the full column in the filter range before combining the other column criteria.

Sheets writes native XLSX top10 and dynamicFilter rules with their thresholds. Use **Reapply** to recalculate after edits. These filters use the same worksheet ranges and row limits as other column filters.

## Saved worksheet filters in Sheets 0.89

Select a range including the header and open **Data → Column filter**. Confirm the range and column. Choose values, including blanks, or use up to two comparisons joined by And or Or. Equals and Does not equal accept wildcards. For example, `Print*` includes both Print and Print & Bind. Apply another column to narrow the results further.

After changing data, choose **Reapply**. **Clear column** removes a single rule. **Clear saved filters** restores the rows excluded by all the worksheet criteria, leaving manually hidden rows alone. These rules affect both SUBTOTAL modes and persist in XLSX and Omega projects. The separate Filter rows box only changes the current view.

This supports worksheet ranges of up to 100,000 data rows outside Excel tables. It compares underlying numbers and text, including cached formula results on import. Formatted dates, grouped dates, colors, icons and table-specific criteria are outside this release. Excel stores only a single hidden flag per row. On import a hidden row that fails the criteria is treated as filtered, even if it was also manually hidden. Unsupported worksheet rules are omitted on export. Inserting or deleting worksheet rows or columns clears the worksheet filter.

## Visible totals in Sheets 0.88

Enter a word in **Home → Filter rows**. The grid keeps the first row, table headings and table totals visible. A table Sum changes as you filter. An ordinary SUM still uses every row. Clear the filter to restore the full view. This text filter applies across the sheet and is temporary. Export saves the unfiltered workbook.

Select cells in the rows to hide and choose **View → Hide selected rows**. **Unhide all rows** restores them. Hidden rows persist in XLSX. Use `=SUBTOTAL(9,D2:D5)` to include manually hidden values or `=SUBTOTAL(109,D2:D5)` to exclude them. Both ignore filtered rows and nested SUBTOTAL formulas. The same distinction applies to function numbers 1–11 and 101–111.

Each subtotal range is limited to five million cells.

## Table totals in Sheets 0.87

Open **Cells → Styles** and choose **Add totals row** beneath a table name. Leave a blank row below the table. The last column starts with Sum. Select a different calculation for each column, or enter a custom formula in the totals cell. Choices include average, count, numeric count, minimum, maximum, sample standard deviation and sample variance.

Use `=Orders[[#Totals],[Amount]]` to read the total. Ordinary column references and #Data exclude the totals row. #All includes it. XLSX saves the row, function choices and custom formulas. Removing totals clears standard calculations and the Total label. Custom entries remain outside the table.

Remove the totals row before extending the table. Headerless tables remain unsupported.

## Editing Excel tables in Sheets 0.86

Enter a value in a blank row immediately beneath a table to extend the table by one row. Sheets copies consistent current-row formulas and available formats. Entering a current-row formula such as `=[@Qty]*[@Rate]` in a blank column fills the other data rows. You can replace a uniform calculated column by editing one formula. A manual override prevents automatic filling in that column.

Changing a header through a single-cell edit updates direct table references throughout the workbook. Names must be nonempty and distinct. Text inside quotes, including an address passed as text to INDIRECT, stays unchanged. These automatic changes apply to single-cell edits on unprotected sheets. They skip occupied rows, merges, protected ranges, spill results and tables that would exceed 20,000 cells. Bulk pastes and ordinary A1 formula filling are outside this feature.

## Excel table formulas in Sheets 0.85

Select a header row and the data beneath it. Choose **Home → Format as Table**, enter a unique **Excel table name**, then choose **Format as Excel table**. Leaving the name blank creates the next available Table1, Table2 and so on. You can create multiple non-overlapping tables on a sheet. Removing a definition leaves the cells in place and can break formulas referring to that table.

Use `=SUM(Orders[Amount])` for a column total, `=[@Qty]*[@[Unit price]]` for a calculation in one row, or `=SUM(Orders[[#Data],[Qty]:[Amount]])` for a span of columns. References also work across worksheets and inside INDIRECT. The calculator recognizes table names, #All, #Headers, #Data and #This Row. Export converts current-row shorthand to Excel's long form.

Use header-based tables up to 20,000 cells. The worksheet calculator resolves table references. Separate tools such as Goal Seek may not.

## Dynamic worksheet references in Sheets 0.84

Choose **Formulas → Lookup → INDIRECT**. If B3 contains April, `=SUM(INDIRECT(B3&"!B3:B5"))` adds April's B3 through B5. Changing B3 to May switches the worksheet. For names with spaces, surround the sheet name with single quotes in the reference. Use `=INDIRECT("R[-1]C",FALSE)` to read the cell above. The original formula is saved to XLSX.

The worksheet calculator supports A1, absolute and relative R1C1, workbook range names and rectangular references up to 100,000 cells. It resolves targets when the workbook recalculates, with a 16-pass limit for chained selectors. External workbooks, whole rows and columns and dynamic array spills are outside this implementation. Tracing displays the resolved target. Separate tools such as Goal Seek do not resolve dynamic addresses.

## Lookup and engineering formulas in Sheets 0.83

**Formulas → Lookup** includes `LOOKUP`. For example, `=LOOKUP(B11,D5:D8,E5:E8)` selects the last threshold at or below B11 and returns its associated rate. Sort thresholds in ascending order. Vector inputs must have matching lengths. The two-argument array form searches across the first row of wide arrays and down the first column otherwise. Each input range is limited to 100,000 cells.

**Formulas → Math** includes `CONVERT` and `GESTEP`. Use `=CONVERT(210,"mm","m")` for 0.21 metres, or `=GESTEP(B11,10)*80` to add 80 when B11 reaches 10. Unit names are case-sensitive. Supported families include length, mass, volume, area, speed, time, temperature, energy, power, force, magnetism, pressure and information. Unknown or incompatible units return #N/A. The engine registers 484 names including aliases and engine-specific functions.

## Custom slide sizes in Slides 0.82

Use **Design → Slide size** to choose widescreen, standard 4:3, portrait, square or A4 portrait, or enter custom dimensions from 1 to 56 inches per side. Swap the dimensions to switch orientation. **Resize all slides** fits and centers the content by default. Turn that option off to keep the original object coordinates, which may leave objects outside the new page.

Slides retains supported PowerPoint page sizes on import and export. Thumbnails, the editor, presentation mode, printing and PNG use the deck aspect ratio. PNG export uses two pixels per point up to 4096 pixels on the longest side. Slides sent to Video are centered in a 1920 × 1080 frame with black bars when necessary. Background images fill the page and can crop or stretch. Check text wrapping and inherited graphics after resizing.

## Editable groups and slide sizing in Slides 0.81

Select an object and open **Arrange object**. **Group with previous** and **Group with next** combine adjacent objects or groups in layer order. Drag a member or change its Left or Top value to move the outer group. Bring to front and Send to back move the entire group. **Ungroup** removes one level at a time. Formatting, resizing, rotation, copying and deleting still target the selected member.

Slides imports and exports nested PowerPoint groups for supported objects. It applies group transforms to the children and rebuilds group bounds when saving. Original group names, group-level animations, group effects and unsupported shapes may be lost. The exported widescreen slide now matches the editor's 960 × 540 point canvas, fixing size and position drift on reopen.

## Object orientation in Slides 0.80

Select a picture, text box or rectangle and use **Arrange object** to set an angle, turn it 90° clockwise, flip either axis or reset its orientation. Slides reads PowerPoint rotation and flip settings, including group turns around a shared centre. The editor, PNG and video slide renderer, and PPTX export apply these settings.

Complex combinations of nested rotations and nonuniform scaling can differ from PowerPoint. Keep the original for group structure, group-level animation and advanced typography.

## Grouped graphics in Slides 0.79

When opening PPTX, Slides follows nested groups on slides, layouts and masters. It applies the group offsets and horizontal and vertical scales to supported object boxes in drawing order. Hidden groups are skipped. Slide objects can be edited individually. For inherited graphics, use **Make artwork editable** first.

Keep the original for scaled typography and group-level animation.

## Inherited artwork in Slides 0.78

Slides now imports top-level master and layout text, solid rectangles and embedded PNG, JPEG and GIF pictures behind slide content. New slides inherit this artwork from the current slide. In **Slide master**, use **Hide inherited artwork** to switch it off or **Make artwork editable** to turn it into ordinary objects on that slide. Save the Omega project to retain the separate layer.

PPTX export places visible artwork on each slide as ordinary objects. It does not recreate shared masters. Keep the original for complex shapes, picture crops, effects and original master definitions.

## PowerPoint layout import in Slides 0.77

When opening PPTX, Slides follows the slide layout, master and theme to resolve missing placeholder positions, dimensions, basic first-run text styles, theme colors, Latin fonts and backgrounds. Direct slide values take priority. Export writes the resolved appearance to individual slide objects. Keep the original for editable master definitions, mixed text runs, color transformations and complex background effects.

## Power Pivot report setup in Sheets 0.76

Select **Home → Import Power Pivot**, choose a trusted workbook, open a source table and choose **Data → Data model**. Select **Related table** or **Second lookup** to fill the matching keys and ranges from active many-to-one relationships. A report uses up to two lookups at once. When several links lead to the same table, the first matching pair is suggested. Check the key fields before creating the report.

Review an **Imported measure**, then choose **Add to preview**. Sheets adds referenced measures from the same table first. It preserves existing report definitions and rejects circular references. For recognized built-in counts with empty source expressions, Sheets labels its suggested COUNTROWS calculation. The original metadata stays on separate worksheets. Unsupported DAX can be edited in the preview before creating the report.

The picker supports up to 256 eligible relationships and 512 measure candidates per source, with source expressions up to 2,048 characters. Each report supports 12 measures totaling up to 6,000 characters. Save an Omega project to retain the choices, or use **XLSX with Omega reports** to keep the selected report settings and editable measures. The original binary model remains read-only.

## DAX date windows in Sheets 0.75

In **Data → Data model**, group sales by the source date column. For a July fiscal year, enter these measures.

```text
Revenue = SUM(Sales[Amount])
Year so far = TOTALYTD([Revenue], Sales[Day])
Fiscal so far = TOTALYTD([Revenue], Sales[Day], "6/30")
Prior month = CALCULATE([Revenue], PREVIOUSMONTH(Sales[Day]))
Rolling week = CALCULATE([Revenue], DATESINPERIOD(Sales[Day], MAX(Sales[Day]), -7, DAY))
```

Use whole-day serial numbers for the rolling example. For ISO text dates, use an explicit DATE expression as the anchor. The window replaces the date grouping or selection and retains other axes and filters. Duplicate transactions contribute to sums. COUNTROWS on a date window counts distinct source date values. Grand totals evaluate the measure again in the total context.

Supported functions include DATESMTD, DATESQTD, DATESYTD, TOTALMTD, TOTALQTD, TOTALYTD, DATESBETWEEN, DATESINPERIOD, DATEADD, SAMEPERIODLASTYEAR, PARALLELPERIOD and the PREVIOUS and NEXT functions for day, month, quarter and year. Fiscal ends use M/D. Use a single consistent source date representation without timestamps. DATEADD and SAMEPERIODLASTYEAR require contiguous dates, including in the grand total. Put a date window first in CALCULATE. Nested date windows, separate marked calendar tables and calendar-based DAX extensions are outside this subset.

Choose **XLSX with Omega reports** to retain editable Omega measures. Reopen the workbook, edit the sales sheet and choose **Data → Edit data model → Refresh report** on the report sheet. The XLSX contains snapshot values and Omega report definitions. It does not create a native Excel Power Pivot model.

## VBA text processing in Sheets 0.74

In a blank sheet, open **Formulas → VBA worksheet macros → Import VBA source** and choose [PrintQueue.bas](docs/PrintQueue.bas). Preview the three proposed writes. Apply puts the matching job names in N2, the count of numbered jobs in N3 and the revised hold label in N4. Use a blank sheet to avoid overwriting data.

Split and Filter return zero-based arrays even with Option Base 1. Join combines a one-dimensional array. Like supports *, ?, #, bracket lists, character ranges and negation. Option Compare Text enables case-insensitive string comparisons in expressions, Select Case and text searches. StrComp, InStr, InStrRev, Replace, Filter and Split accept vbTextCompare, vbBinaryCompare or vbUseCompareOption. The default is binary.

Matching uses simple Unicode casing with stable UTF-16 offsets. Windows locale-specific sorting and multi-character expansions can differ. The interpreter limits operations, rejects invalid patterns and does not run macros automatically.

## Statistics and cell information in Sheets 0.73

In **Formulas → Math**, use `MODE.MULT(A1:A10)` to list every tied mode vertically. Leave room below the formula for up to half the number of input cells. The XLSX exporter trims unused rows from the saved array. MODE, MODE.SNGL and MODE.MULT accept multiple ranges and individual numbers. With no repeated numbers they return #N/A.

Use `PROB(A1:A4,B1:B4,1,3)` to add probabilities for outcomes from 1 through 3 inclusive. Omit the final argument for a single outcome. Supply matching numeric lists and positive probabilities totaling one. Probability and mode calculations accept up to 100,000 input positions per list or combined mode arguments.

**Formulas → Information** includes N, TYPE and ERROR.TYPE. For example, `N(TRUE())` returns 1, `TYPE("23")` returns 2 for text and `ERROR.TYPE(1/0)` returns 2 for division by zero. Error reporting covers the engine's supported Excel errors. External data types, #NULL! and #GETTING_DATA are outside this subset.

## Custom column widths in Writer 0.71

For two or three columns, open **Page & typography → Custom column widths**. Adjust widths and gaps in points. Changing an input takes space from the next column, or the previous one when editing the last width. A small diagram shows the proportions. To edit a later section, use **Layout → Sections** and expand the numbered section's column widths. Changing the column count resets the widths.

Writer reads and writes individual DOCX column widths and gaps in twentieths of a point. When the page width changes, Writer preserves the gaps and scales the columns proportionally.

## Automatic column flow in Writer 0.72

Print or export a PDF to flow paragraphs and headings through custom widths without manual breaks. Writer measures formatted text at each column width, splits at whitespace, respects keep-with-next groups and balances the final page. Check the PDF for printer and font differences.

For precise placement or mixed content, insert one explicit column break per boundary on each page. Two columns need one break and three columns need two. The scrolling editor uses equal widths. Book layout uses its own frames. Without a complete set of manual breaks, complex content such as tables and pictures, continuous section changes, unplaceable blocks and sections exceeding safety limits (1,500 blocks, 200,000 characters or the measurement budget) can revert to equal-width flow.

## Writer column layout in 0.70

Use **Layout → Columns** to cycle between one, two and three columns. In Page & typography, set the gap in points and optionally add a line between columns. Use **Layout → Column break** to move the following text to the next column. **Page break** starts a new physical page. In a single column, a column break also advances to the next printed page.

The first section uses the document controls. Later sections can have their own gap and separator in Sections. DOCX import and export preserve explicit page and column breaks, including breaks inside formatted runs. When printing a document with multiple sections, Writer uses the column count and spacing of each section. The scrolling editor uses the first section's column layout. Book layout uses its own linked frames.

Review the PDF before printing, especially when the source uses automatic column balancing.

## Writer binding margins in 0.69

Choose **Layout → Margins → Individual margins**. Enter a binding gutter in millimetres. Enable **Mirror margins** for facing pages. The inside edge is on the left of odd pages and the right of even pages. For top-bound pages, turn mirroring off and enable **Gutter at top**. The gutter adds space to the specified margin. Use the section controls to set a different gutter for later sections.

The continuous editor shows the first page's margins. Print and PDF alternate sides for mirrored pages. Book layout has independent inside and outside settings. DOCX export preserves the binding allowance separately from the base margins and stores the document's mirror and top binding settings. Header and footer distances are preserved in DOCX. PDF uses the browser's header and footer placement.

Single-column sections now honor explicit paragraph page breaks in PDF. Multi-column flow, continuous section changes, right-to-left binding and precise parity with every Word document remain limitations.

## VBA dates in 0.68

In Sheets, open **Formulas → VBA worksheet macros**. Preview a trusted module before applying changes. This example writes the last day of February 2024 and its English weekday name.

```vb
Sub Main()
  Dim due As Date
  due = DateAdd("m", 1, #1/31/2024#)
  Range("A1").Value = due
  Range("A1").NumberFormat = "yyyy-mm-dd"
  Range("B1").Value = WeekdayName(Weekday(due))
End Sub
```

DateSerial accepts relative months and days. TimeSerial accepts overflow in minutes and seconds. DateAdd clamps missing month-end days, and DateDiff counts interval boundaries. Use DatePart, Year, Month, Day, Hour, Minute, Second, Weekday, WeekdayName or MonthName to inspect dates. Date, Time and Now use one local clock reading per preview. Date variables, parameters and function results use numeric serials. IsDate, CDate, DateValue and TimeValue accept ISO dates, US month/day/year with four-digit years, and clock times. VBA literals use # delimiters. DateSerial maps two-digit years to 1930–2029.

This interpreter supports nonnegative OLE dates, English names and Gregorian calendar arithmetic. Worksheet dates before March 1900 use a different serial convention. Prefer four-digit years and dates from March 1900 onward. DateAdd with "w" counts calendar days, including weekends. The interpreter does not use the Windows locale or run external code.

## DAX calendar measures in 0.67

In Sheets, choose Data → Data model. For a source called Jobs with Started, Delivered and Copies columns, try these measures.

```
Working days = SUMX(Jobs, NETWORKDAYS([Started], [Delivered]))
Elapsed hours = SUMX(Jobs, DATEDIFF([Started], [Delivered], HOUR))
Q1 copies = SUMX(FILTER(Jobs, QUARTER([Started]) = 1), [Copies])
```

Working days include both endpoints and count each job separately. Use weekend code 1 for Saturday and Sunday, 7 for Friday and Saturday, or 11 for Sunday alone. Codes 1–7 and 11–17 are supported. An optional fourth argument such as VALUES([Holiday]) supplies distinct dates from the current scope. DATEDIFF counts signed interval boundaries from SECOND to YEAR, with Sunday starting each WEEK. WEEKNUM with return type 21 uses ISO weeks.

Use spreadsheet date serials from March 1900 through December 9999 or ISO date text with optional clock time. Calculations are independent of the computer's time zone. DATE, DATEVALUE, TIME, TIMEVALUE, YEAR, QUARTER, MONTH, DAY, HOUR, MINUTE, SECOND, EDATE, EOMONTH and WEEKDAY are also supported. Dates return numeric serials. Use **XLSX with Omega reports** to retain editable definitions. The file stores Omega report metadata and ordinary worksheet results. It does not create an Excel Power Pivot model.

## Sheets formulas in 0.66

Under Formulas → Text, use `VALUE("₹12,34,567.89")` to convert grouped numbers to a numeric cell. VALUE recognizes Western and Indian comma grouping, decimal points, common currency symbols, percentages, accounting negatives, scientific notation, ISO dates, month/day/year with four-digit years and clock times. It uses the Excel 1900 calendar and fixed punctuation. Use NUMBERVALUE for other separators, including scientific notation such as 2,5E3.

Under Formulas → Math, PERMUT counts ordered selections without replacement. BINOM.DIST.RANGE returns an inclusive binomial probability, or a single probability when the upper limit is omitted. This version supports up to one million trials. Larger counts return #NUM!.

## Transition sounds in Slides

Under **Transitions → Timing**, choose Chime, Bell, Pop or a local mono or stereo PCM WAV up to 1 MiB. Preview plays the cue when the slide opens. Loop sound continues across silent slides until another sound starts, Stop previous is encountered or the show ends. Apply to all copies sound and timing. PPTX embeds WAV audio and standard transition sound actions. Remote audio and compressed WAV formats are unsupported. Video export uses its own audio track. Move reopens as Move in Omega Slides and uses a Fade fallback in other viewers.

## Linked animation starts in 0.56

Select a slide object, then open **Animations → Timing → Start**. On Click advances to the next click group. With Previous uses the preceding object's start. After Previous waits for its entrance, hold and follow-up effect to finish. Delay adds seconds to the selected start. Changing start mode clears the relative delay. Manual keeps the calculated start and lets you choose a numbered click group.

Links follow slide object order, so changing layers also changes which object comes before another. The animation pane shows resolved times in playback order. Up to 20 click groups and 3,600 seconds of linked delay are supported. Past those limits, times and groups are capped. Starting in 0.57, PPTX export writes the resolved timing in the standard slide timeline and the editable link in an optional Omega extension. On reopening, Slides restores a link only if its object order and calculated timing agree with the native timeline. Editors can remove this extension or modify the timeline. In those cases affected starts reopen as manual timings. Save an Omega project to retain the original links. Move transitions override individual entrance effects in the preview.

## Writer illustrated table pagination in 0.55

Open a DOCX and select Book layout. Tall rows can now continue across pages with horizontally merged cells, inline pictures, manual line breaks, superscripts and footnote markers. Repeated table headings retain their position relative to the mirrored margins. The page preview uses copies of the cells and leaves the editable table intact.

Pictures stay whole. Vertically merged groups, nested tables and objects taller than the printable area still need enough space to fit. Check the PDF before printing, particularly with floating images or custom fonts.

## Sheets buyer comparisons in 0.54

In Data → Data model, compare two periods in each report group. This example counts buyers who appear in both periods and sums their current sales.

```text
Returning buyers =
VAR earlier = CALCULATETABLE(VALUES(Sales[Buyer]), FILTER(Sales, [Period] = 1))
VAR current = CALCULATETABLE(VALUES(Sales[Buyer]), FILTER(Sales, [Period] = 2))
RETURN COUNTROWS(INTERSECT(current, earlier))
Returning sales =
VAR earlier = CALCULATETABLE(VALUES(Sales[Buyer]), FILTER(Sales, [Period] = 1))
RETURN CALCULATE(SUM([Revenue]), FILTER(Sales, [Period] = 2), earlier)
```

Use EXCEPT(current, earlier) for new buyers and reverse the arguments for lost buyers. UNION keeps duplicates up to 100,000 output rows, DISTINCT(table) removes them and CONTAINSROW tests membership. EXCEPT and INTERSECT preserve duplicates from their first argument. Comparisons support full rows from one source or projections of the same source column. Text comparisons ignore case and surrounding spaces. Filters use the report's current group unless explicitly reset. Empty COUNTROWS returns zero. Arbitrary joins, mixed table schemas, DAX queries and native Power Pivot model authoring remain unsupported.

## Sheets irregular coupons in 0.53

Under Formulas → Financial, use ODDFPRICE and ODDFYIELD when the first interest payment covers a shorter or longer period than usual. Use ODDLPRICE and ODDLYIELD for a different final period. ACCRINT calculates interest accrued from issue or, with the final argument FALSE and a later settlement, from the first payment. An omitted par amount defaults to 1,000.

For example, `=ODDLPRICE(DATE(2008,2,7),DATE(2008,6,15),DATE(2007,10,15),0.0375,0.0405,100,2,0)` returns about 99.878286 per 100 of face value. Replace the yield argument with that price and change the function to ODDLYIELD to recover 4.05%.

Schedules use 1, 2 or 4 coupons per year and bases 0 through 4. The first coupon must align with maturity on the implied schedule. Partial periods use the selected day count and complete periods count as one coupon. These functions assume fixed rates, a single irregular end and no holiday adjustments. Validate unusual month ends, historical dates and long irregular periods against the instrument terms.

## Slides entrances in 0.51

Select a slide object and open Animations. Reveal wipes right. Wipe up, Wipe down and Wipe left complete the four directions. Split and Split vertical open from the center. Shape, Diamond and Box expand outward. Preview follows the click group, delay and duration. These whole-object entrances use native PresentationML filters on PPTX export. Other effects and paragraph sequences may render differently or be lost during editing.

## Standalone worksheet macros in 0.50

Find the last occupied row with `Cells(Rows.Count, "A").End(xlUp).Row`. The active sheet supports xlUp, xlDown, xlToLeft and xlToRight. End follows a contiguous run or skips a gap to the next occupied cell. Navigation includes calculated spill values and edits made during the current preview. Use two cell references to construct a range dynamically.

```vb
Sub Main()
  Dim lastRow As Long, c As Range
  lastRow = Cells(Rows.Count, "A").End(xlUp).Row
  If lastRow < 2 Then Exit Sub
  For Each c In Range(Cells(2, "B"), Cells(lastRow, "B"))
    If Not IsEmpty(c.Value) And IsNumeric(c.Value) Then
      If c.Value >= 100 Then c.Offset(0, 1).Value = "Review" Else c.Offset(0, 1).Value = "Standard"
    Else
      c.Offset(0, 1).Value = "Check amount"
    End If
  Next c
End Sub
```

Single-line If supports one statement per branch. Use a block for nested conditions. Additional operators include And, Or, Xor, Eqv, Imp, Not, Mod, integer division and powers. Both sides of logical expressions are evaluated. While and Wend, explicit line continuation, CInt and CLng are also supported. Preview is limited to the active sheet, 25,000 operations and three million navigation scan entries. These are selected VBA features. Type coercion, hidden rows, merged cells and other Excel object model behavior can differ.

Run `node tests/macroNavigation.mjs` for navigation, loop limits, numeric operators and rollback checks.

## Editable reports in XLSX in 0.49

For a workbook containing an Omega data model report, choose **Export → XLSX with Omega reports** or **File → Save with reports**. Reopen the XLSX in Omega Sheets, select the report sheet and choose **Data → Edit data model**. Review the preview before refreshing. Refresh replaces the entire report sheet's contents, including manual edits. Protected report sheets must be unprotected first.

This option embeds editable DAX expressions, source and lookup references, groupings and filter values in a custom XML part. Use ordinary **XLSX** export to omit these definitions when sharing. Both exports include the worksheet cells and source sheets. Other applications can display the results and may drop custom XML when resaving. Excel does not treat the Omega definitions as a native Power Pivot model. Keep the Omega project as a backup.

The reader only follows internal workbook relationships to supported custom XML parts. It limits combined XML input to 2 MiB and checks sheet names, ranges and field indexes. If a source sheet is missing, the affected report opens as ordinary cells. Importing report definitions does not refresh or run them automatically.

## Sheets data model in 0.48

In Data model, define an amount measure and use it to rank distinct buyers. For a source sheet named Sales with Buyer and Revenue columns, try these measures.

```
Sales total = SUM(Sales[Revenue])
Top sales = MAXX(VALUES(Sales[Buyer]), [Sales total])
Buyer ranking = VAR names = DISTINCT(Sales[Buyer])
RETURN CONCATENATEX(names, Sales[Buyer], ", ", [Sales total], DESC, Sales[Buyer], ASC)
```

VAR and RETURN bind local names in the current evaluation context. VALUES and DISTINCT accept one source column. Iterating the result lets earlier measures use the matching source rows for each value. CONCATENATEX accepts multiple order expressions. Reports can display text, Boolean and numeric measures. Save as an Omega project to retain editable measures. Standard XLSX export carries the resulting cells. Version 0.49 adds an optional editable export. Native Power Pivot model authoring remains unsupported.

Run `node tests/daxVariables.mjs` for grouped, filtered and matrix examples and invalid inputs.

## Writer table pagination in 0.47

Book layout can start a long text row below a heading and continue the row on the next page. Table headers repeat, and failed split attempts leave the original cells intact. Page break before on a cell's first paragraph starts a new page at the row boundary. Keep with next on a cell's final paragraph links adjacent rows. If a chain is taller than a page, Writer relaxes that preference while preserving vertically merged groups.

These rules apply to simple tables. Splitting inside a row needs text cells without spans or embedded objects. An indivisible row that exceeds the printable area can still require a larger trim size or edits. The desktop test imports a DOCX fixture, verifies page contents and compares the number of pages with PDF output.

## Transition options in 0.46

Select a transition, then use Effect options in Timing. Push and Wipe support four directions. Cover and Uncover also support diagonals. Strips can start from any corner. Blinds, Checkerboard, Comb and Random Bars have horizontal and vertical orientations. Split combines orientation with inward or outward motion. Box and Zoom offer In and Out. Wheel supports one, two, three, four and eight spokes. Fade and None support going through black.

Apply to all copies the effect option together with duration and slide advance settings. PPTX import uses the standard direction and spoke defaults when attributes are omitted. Box exports as a standard zoom transition with an optional Omega attribute to restore the Box appearance. Unsupported options fall back to a preset. Playback remains an approximation, especially when the outgoing slide is visible in PowerPoint.

## Slides transitions in 0.45

The Transitions ribbon now includes Uncover, Random Bars, Checkerboard, Comb, Dissolve, Strips, Wedge, Newsflash and Random. Preview the effect and set Duration in seconds. Clear On mouse click to keep a slide on screen until its timer finishes or the presenter uses an arrow key. Clicks can still start object animations. Set After to zero to disable automatic advance.

PPTX export writes native transition names, the click setting, an exact duration between 0.1 and 10 seconds and a fallback speed for older viewers. The player approximates some effects, including Uncover, and now supports direction changes. Move still exports as Fade. Run `node tests/slidesRibbon.mjs` after building with Chromium available to test the gallery.

## Financial calculations in 0.44

Sheets now calculates PRICE, YIELD, DURATION, MDURATION, COUPNUM, COUPDAYBS, COUPDAYS, COUPDAYSNC, COUPPCD and COUPNCD for regular coupon schedules with annual, semiannual or quarterly payments and day-count bases 0 through 4. For a bond quoted per 100 of face value, try `=PRICE(DATE(2008,2,15),DATE(2017,11,15),5.75%,6.5%,100,2,0)`. The result rounds to 94.63.

Use IRR for equal intervals and XIRR for dated flows. The initial guess can select a different root when cash flows change sign more than once. Other additions include ACCRINTM, AMORLINC, VDB, FIXED and DOLLAR. VDB supports up to 100,000 periods. FIXED and DOLLAR return US English text with up to 100 decimal places.

Run `node tests/financial.mjs` for numerical checks including independent coupon cash-flow sums. The desktop scenarios also check workbook export and reopening.

## Slides timing in 0.43

Slides exports whole-object entrances, click groups, delays, after-effects and line or arc paths as native PresentationML timing. Video poster IDs are reserved before assigning other shape IDs. Supported effects reopen in the animation pane. Unused click numbers are compressed. The editor handles one entrance and one follow-up per object. PowerPoint-specific easing, arbitrary paths, paragraph builds and interactive triggers can differ or be omitted. Keep the Omega project as the editing source, or use Edit a copy for targeted text changes to an existing presentation.

## File preservation and print tools in 0.42

- Home → Edit a copy supports targeted PPTX and PPTM slide and note edits. It leaves unrelated package parts alone, including media, master definitions, animations and any VBA project. Only use trusted files. Regular Slides export still rebuilds the deck.
- Organize PDF combines, extracts, duplicates, rotates and reorders page ranges. Use simple unsigned documents. Forms are excluded and document-level links, tags and outlines can be lost.
- Writer book layout can split long paragraphs containing footnotes while keeping the note on the page with its reference. Slides adds funnel, pyramid and matrix diagrams, footer fonts, numbering offsets and a first-slide exception.
- Settings offers optional automatic downloads from the official GitHub release. A signed installation, a matching publisher certificate and timestamp, a matching version and a GitHub SHA-256 asset digest are required. The app checks the installer before showing it in Explorer. Installation remains manual. Unsigned previews can use View release.

## Recording and calculation updates in 0.41

- Slides → Record starts an Omega Video project. A microphone take divides the narration time evenly among static slide images, with a minimum of 0.25 seconds per slide. A screen take creates a single silent clip. Video can also append screen clips or replace narration. Capture requires confirmation for each take. Stop within two minutes or 44 MiB. Screen capture includes notifications and everything visible on the chosen display.
- Slides → Animations → Animation pane groups objects by click and displays their timing. Select an object and set After entrance to Line path or Arc path, then adjust displacement and timing. Save as an Omega project to retain animation settings. Box, Plus, Wheel and Cover slide transitions also export to PPTX.
- Sheets adds PRICEMAT and YIELDMAT, faster single-cell undo and smaller bulk comparisons. The standalone VBA interpreter adds binary InStrRev and Replace, Space and Sqr. Data model reports support PV, FV and PMT for periodic cash flows with rates above −100%.
- Run node tests/largeSheet.mjs for the 25,000-row calculation test. The desktop scenarios use synthetic media tracks for recording. These checks do not verify the operating system's device permissions or physical hardware.

## Slides preview in 0.40

The collapsible ribbon groups offline tools under eleven tabs. Try Home → Layout, Design → Themes, and View → Slide sorter. Record supports rehearsal timings and sending slides to Omega Video. PPTX text formatting imports the first run and paragraph per box. Mixed formatting within a box is flattened.

## Illustrated paragraphs in Writer

Book layout uses bundled Tinos for unstyled body text and Arimo for running heads and folios. Both are available in the Writer font menus and work offline. Existing books without an explicit font can reflow. Select Georgia in Body font to request the earlier typeface on systems that provide it. Explicit fonts and uncovered characters can still vary between computers.

Book layout can continue long paragraphs containing inline pictures, line breaks and footnotes across pages. When a heading and its entire paragraph cannot fit on a fresh page, Writer tries to keep the heading with the first lines. Front and behind-text layers, oversized individual objects and nested tables can still require manual layout.

## What's new in 0.39

- Writer preserves more mixed-page DOCX settings and adds Spanish and French spelling. Slides supports alignment, layering, timed transitions and a quarterly review deck.
- Sheets adds five financial functions, a faster single-cell recalculation path, column names from headings, percentage pivots, normalized charts, query operations and standalone VBA and DAX functions.
- Versions keeps earlier recovery checkpoints. Desktop saves use temporary files before replacement. Settings offers optional checks for published GitHub releases.
- See [coverage and limits across all 15 priorities](docs/Progress-0.39.md) for details and Windows signing instructions.

## Changes in 0.38

- Select input cells in Sheets and choose **Review → Allow edit ranges**. A green underline marks the inputs. Use **Protect sheet** to lock other cells and **Protect workbook** to keep the worksheet list fixed. These controls prevent accidental edits without passwords or encryption.
- Open **Review → Show all notes** to read classic cell notes across worksheets. Use **View → Hide sheet** and **Unhide sheet** to manage tabs. See [Sheets coverage](docs/Sheets-coverage.md) for limitations.

## Changes in 0.37

- In Sheets, select a single row or column of numbers and use **Insert → Sparklines**. Choose line, column or win/loss and a blank destination. Change a source value to update the graphic. Export to XLSX to share native sparklines.
- Use **Insert → Illustrations** for PNG and JPEG pictures, icons, screenshots, shapes and diagrams. Use **Page Layout → Arrange** to select an image, resize it, move it to the current cell, change order or remove it. Artwork is saved as pictures.
- Use **Formulas → Trace precedents** or **Trace dependents** for direct references. Click a result to visit the referenced cells. Use **Watch window** to monitor values during editing or **Error checking** to locate formula errors.
- Choose margins and separate print settings for gridlines and headings in **Page Layout**. See [Sheets coverage](docs/Sheets-coverage.md) for limits.

## Changes in 0.36

Omega Sheets has a nine-tab ribbon, an expandable formula bar with accept and cancel controls, and active row and column highlighting. Select a range to apply fonts, sizes, alignment, number formats and text wrapping. Insert offers chart shortcuts. Formulas includes common functions and a formula display toggle. Review navigates cell notes.

See [Sheets commands and limitations](docs/Sheets-coverage.md) for details.

## Changes in 0.35

- **Insert → Shapes** offers 12 thumbnail choices. Select the picture and use **Layout → Edit drawing** to add text, switch shapes or change the fill, outline and text colors.
- **Insert → Diagram gallery** previews process, cycle, hierarchy, timeline and matrix layouts. Enter two to eight labels, one per line. The first label is the parent in a hierarchy.
- **Layout → Arrange** rotates and flips pictures without rewriting their pixels. Reset clears both transformations. The picture panel uses the same rotation settings.
- DOCX stores rotation and flips in DrawingML and displays gallery drawings as PNG images. Writer stores its editable labels and settings in a drawing extension. Other editors may discard this extension when resaving. Keep an Omega project as the editable original.

## Changes in 0.34

- Choose **Insert → Icons** to search 47 bundled icons, select a size and color, and insert a PNG. On Windows, **Screenshot** asks before hiding Writer and capturing the current display. Check what is visible behind the app first.
- Use **View → Side by side** to pick a second Writer project from your local library. Sync links relative scroll positions. Reset returns both panes to the top.
- **Immersive reader** reflows text with independent size, spacing, line width and color settings. On Windows, **New window** opens a second, read-only view that follows edits. **Arrange all** tiles the editor and reader on displays at least 1460 logical pixels wide.
- In the Windows app, Home offers paste choices for keeping formatting, merging with the destination and pasting plain text.

## Changes in 0.33

- Use **References → Insert endnote** and **Show notes** to navigate, edit, convert or remove notes. DOCX export uses separate footnote and endnote parts. Book layout places endnotes after the manuscript.
- **Manage sources** links book records to new citations. Edit a source or change the citation style to refresh linked text and generated bibliographies. Use **Update lists** after changing marked entries. Book layout adds page locators to new figure, index and authority lists.
- In **Mailings → Edit recipient list**, filter and sort a CSV or XLSX list, exclude individual records, then check the preview before exporting. Recipient choices stay in the open panel.
- **Layout → Selection pane** lists manuscript pictures. Set alignment, text wrapping, anchor and layer order. Find and replace now offers whole-word matching and previous-match navigation.

See [Writer command coverage](docs/Writer-coverage.md) for interoperability limits.

## What's new in 0.32

Writer adds page backgrounds, text watermarks, page and paragraph borders, line numbers, Format Painter, case conversion, paragraph sorting, reusable text, basic citation management, address layouts, additional document views and local read aloud. See [Writer command coverage](docs/Writer-coverage.md) for the supported formats and limitations.

Use **Design → Watermark** to add a short label. **Home → Format Painter** copies common formatting from the cursor position. Select destination text and click the same command again. In **References → Manage sources**, add a book and choose Cite. Use **Bibliography** to insert an editable snapshot.

## What's new in 0.31

Writer now has ten ribbon tabs. Use **Home** for text formatting and style previews, **Insert** for pictures and page elements, **Design** for font and line-spacing presets, and **Layout** for page settings. **References**, **Mailings** and **Review** open the relevant editing panels. **View** controls zoom, rulers and focus. **File** provides export and print options, and **Help** lists shortcuts.

Search the document from the title bar with Enter. Use Ctrl+F or Ctrl+H for the full find and replace controls. Collapse the ribbon with the chevron and select a tab to expand it again. The Table tools, Word tools and Book layout shortcuts remain available above the command groups.

## What's new in 0.30

Standalone Sheets reports can rank a target, summarize leading records, test whether a filtered table is empty, and combine comparisons with `&&` and `||`. Try these measures on a Sales worksheet with numeric Budget and Spent columns.

```dax
Largest two = SUMX(TOPN(2, Sales, Sales[Budget], DESC, Sales[Spent], ASC), Sales[Budget])
Rank of 100 = RANKX(Sales, Sales[Budget], 100, DESC, DENSE)
Over budget = COUNTROWS(FILTER(Sales, Sales[Budget] > 0 && Sales[Spent] > Sales[Budget]))
No sales = IF(ISEMPTY(FILTER(Sales, Sales[Budget] > 0)), 1, 0)
```

Each measure runs separately for the current group and grand total. TOPN includes every record tied at the boundary across all specified keys. RANKX uses the expression in the current report context when the target is omitted. For example, after defining Revenue, use `Rank = IF(ISINSCOPE(Sales[Product]), RANKX(ALLSELECTED(Sales[Product]), [Revenue], , DESC, DENSE), BLANK())`. Group by Product to compare selected products within each column of the report. ALL(Product column) clears the selection on that column as well. In CALCULATE, REMOVEFILTERS on a single source column also restores its peer rows. Column filter removal supports direct group contexts, excluding nested rescoping and related table columns. SKIP counts all better records, while DENSE counts distinct better values. Both default to descending order. Use a single data type per key. Ranking and top-row selection work at measure level. The interpreter supports a subset of DAX and these measures run on worksheet data, including supported model snapshots.

## What's new in 0.29

Sheets now calculates the 12 Excel database functions offline. Use DSUM, DPRODUCT, DCOUNT, DCOUNTA, DGET, DMIN, DMAX, DAVERAGE, DVAR, DVARP, DSTDEV and DSTDEVP with a table and a separate criteria range.

For example, put **Region** and **Qty** in A1 and B1, then enter records in rows 2 through 10. Copy both headers to D1 and E1. Enter **North** in D2 and **>5** in E2. The formula `=DSUM(A1:B10,"Qty",D1:E2)` adds quantities above five in regions beginning with North.

- Conditions on the same row must all match. Additional criteria rows provide alternatives. Repeat a header to specify both lower and upper bounds. A completely blank criteria row matches every record.
- Use a column name or a one-based column number. DGET returns #NUM! for multiple matches and #VALUE! for none. Text comparisons ignore case and support * and ? wildcards with ~ escaping.
- The current implementation supports header-based criteria, with up to 100,000 cells per range and a bounded comparison budget. Excel's calculated criteria with unrelated headers and locale-specific date parsing remain unsupported.

## What's new in 0.28

In **Sheets → Formulas → VBA worksheet macros**, use a range variable to process a block of cells. This example reads B2 through B6 and writes twice each value to column C. Choose **Preview macro** to check the targets before applying changes.

```vb
Dim source As Range
Dim item As Range
Set source = Range("$B$2").Resize(5, 1)
For Each item In source.Cells
    With item.Offset(, 1)
        .Value = item.Value * 2
        .Font.Bold = True
    End With
Next item
Range("C7").Value = WorksheetFunction.Sum(Range("C2:C6"))
```

- Pass a rectangular range to a helper declared with an `As Range` parameter. Use `Cells(row, column)`, `Row`, `Column`, `Address`, `Count`, `Rows.Count` and `Columns.Count` on the range.
- The built-in WorksheetFunction subset includes Sum, Average, Min, Max, Product, Median, Count and CountA. It can read numeric values written earlier in the preview. Apply formula changes before reading their results in another preview.
- Range operations work on the active worksheet. Value and Value2 return a scalar for one cell and a one-based two-dimensional array for a block. Use IsArray, LBound and UBound, edit entries with data(row, column) and assign the array to an equally sized Value or Value2 range. Rows are dimension 1 and columns are dimension 2. Reads, copies and writes count against the macro budget. Dim and ReDim support one- and two-dimensional Variant arrays with explicit lower bounds or Option Base 0/1. ReDim Preserve changes only the final upper bound. Use Array, For Each and Erase to build, traverse and reset arrays. A vector writes to one matching row. Each allocation is limited to 20,000 elements. Typed arrays, higher dimensions, workbook events and external automation remain unsupported. If a statement fails, the preview discards pending writes.

## What's new in 0.27

- In Sheets, use **LINEST**, **LOGEST**, **TREND**, **GROWTH** and **FREQUENCY**. Leave the output area empty for array results. For example, `=LINEST(B1:B4,A1:A4,TRUE,TRUE)` returns five rows of regression statistics. XLSX export and import now use the same list of supported array formulas, so cached results can be recalculated after reopening.
- Regression accepts a numeric row or column of observations and up to 32 independent predictors. Each input range is limited to 100,000 cells. Use a literal TRUE or FALSE for the statistics option. Dependent predictor columns can produce a numeric error. LOGEST and GROWTH require positive observations.
- In **Data → Data model**, use VAR.P, VAR.S, STDEV.P, STDEV.S, PERCENTILE.INC or PERCENTILE.EXC with a numeric source column. Their X counterparts take a table and expression, such as `Spread = STDEVX.S(Sales, Sales[Budget] - Sales[Spent])`. Each measure is evaluated for the current report group and again for the total. Variance and standard deviation require at least two numeric observations per evaluated group.

## What's new in 0.26

**Word tools → Revisions → Original Word changes** now lists tracked edits in standard headers, footers, footnotes and endnotes alongside the main document. Accept or reject supported text edits and simple paragraph or character formatting revisions. Each card shows the part name and reviewer. For formatting, the previous and current Word properties appear in order. Save reviewed copy rewrites only parts with a decision. Inspect pending revisions and private metadata before sharing. Moves, complex fields, nested changes and section revisions remain outside this workflow.

An explicit Latin font now overrides an inherited theme font when exported.

## What's new in 0.25

- Open **Typography & styles → Document theme**. Change the two Latin typefaces and palette, then choose Apply theme. Select text and use Link selected text to follow the chosen font and accent. This affects linked text and fills. Direct formatting, borders and unlinked objects can retain separate colors.
- Choose **Table tools → Theme table** for an accent header and alternating body fills. Imported conditional fills can follow row and column changes. Cell fill overrides the rule for one cell. Reset cell fill restores inheritance. DOCX export generates a theme and native table style definitions for supported fills. Custom effects, script-specific font schemes, table border rules and all original style names are not preserved.
- Book layout uses bundled Tinos for unstyled body text and Arimo for running heads and folios. Both are available in the Writer font menus and work offline. Existing books without an explicit font can reflow. Select Georgia in Body font to request the earlier typeface on systems that provide it. Explicit fonts and uncovered characters can still vary between computers.

Book layout can continue oversized text and illustrated rows on new pages with repeated headers. **Keep row together** toggles Word's row splitting restriction. Merged groups, nested tables and rows with embedded items may still need manual layout changes.

## What's new in 0.24

- **Table tools → Cell borders** changes one edge or all four edges of the selected cell. Choose a line style, width in points and color, then apply. The existing Border and Border weight controls affect the whole table.
- DOCX import reads major and minor Latin fonts, standard theme colors, tints and shades from the usual Word theme part. Fonts must be available locally for a matching preview.
- Writer resolves common inherited table fills and borders, including first and last rows or columns, banding, corners, interior lines and direct cell overrides. Nested tables use their own row and cell formatting. Ordinary DOCX export writes explicit cell formatting, colors and font names. It does not retain a live theme or conditional table style. Reapply banding after rearranging rows. Inspect merged cells, competing borders, complex patterns and script-specific fonts after conversion.

## What's new in 0.23

In Writer, open a DOCX and select **Typography & styles → Linked styles → Edit definition**. Choose a referenced paragraph or character style. Change its parent, typeface, point size, color, weight or slant. Paragraph styles also support alignment and pagination controls. Choose **Update definition** to refresh linked text and derived styles. Clearing a value restores inheritance. Explicit run formatting can take priority.

Save an Omega project to continue editing locally or use DOCX export to write supported definitions, parent links and text references. Writer assigns internal identifiers and imports the ancestors of explicitly referenced styles. Built-in Heading 1 through 9 use outline levels and local formatting. The conversion does not preserve every unused style, theme, table style, language variant or Word toggle interaction. Use the original-layout copy for supported text-only changes when retaining other Word parts is important.

## What's new in 0.22

- Open a DOCX to use inherited paragraph spacing, indents, alignment, pagination flags and common character properties. Writer combines document defaults, paragraph and character style ancestry and direct formatting. It imports the result as local formatting. Theme fonts, complex script variants and the full editable Word style hierarchy are outside this conversion.
- **Book layout → Edit pages** allows editing individual highlighted text runs inside formatted paragraphs. The surrounding formatting stays in place. Switch to the main editor for fields, links, cross-run selections and paragraph changes.
- Book layout keeps leading and consecutive manual page breaks, including breaks in formatted runs. Long identifiers that exceed an entire page can split at Unicode grapheme boundaries. Check imported layout before printing. Font metrics and pagination still differ from Word.

## What's new in 0.21

- **Word tools → Revisions → Original Word changes** opens a separate DOCX. Check each author's name, date and change ID, then accept or reject individual simple insertions and deletions in body or table paragraphs. Save reviewed copy applies only those decisions to the selected file. Other changes remain in the package. This view does not merge edits from the current editor or manage moves, formatting history or header revisions. Keep originals and check for confidential metadata before distribution.
- **Save original-layout copy** supports text replacements in plain Word paragraphs spanning multiple runs, including repeated paragraphs when the complete paragraph order matches. It preserves run properties and other package parts. Structural or formatting changes, unsupported XML and ambiguous matches can prevent saving. Check formatting at edit boundaries.
- **Book layout → Linked text frames** lets you add a separate plain-text story of up to 50,000 UTF-16 units to an Omega project. Choose a page, drag a frame on the preview or enter position and dimensions in millimetres. Earlier and Later change reading order. A page beyond the manuscript creates extra pages. Check Preflight for possible overlaps. Manuscript text does not wrap around these overlays. Story overflow or invalid bounds disable book PDF export. Frames are specific to the book preview, project and book PDF. They are excluded from DOCX and saved master designs.

## What's new in 0.20

### Writer for Windows

All of these tools run locally, including when Microsoft Office is absent.

1. In **Book layout → Edit pages**, click a highlighted plain paragraph. Edits flow across pages. Choose Finish editing to return to preview. Use the main editor to insert paragraphs, work with rich inline content, tables and graphics.
2. **Word tools → Revisions → Save original-layout copy** asks for the original DOCX. It copies unchanged documents byte for byte. For supported edits it changes only document.xml, retaining the other package parts. Version 0.20 accepted only unique single-run text replacements. Page settings come from the supplied original. Review hidden content, links and metadata before sharing. Use ordinary Export for changes that require rebuilding the document.
3. In **Typography & styles → Linked styles**, capture direct formatting from a paragraph or character selection. Choose a parent under Based on, save a named style and apply it to other selections. Saving the same name and kind updates its linked text and descendants. The Omega project retains the hierarchy. DOCX includes style definitions, references and the supported formatting. Import can flatten Word styles.
4. **Table tools** adds formulas, border weight and nested tables. Select an empty result cell for Sum above, Sum left, Average above, Min above, Max above or Count above. Formulas operate on numeric cells and recalculate in Writer. Remove formula keeps the last result. DOCX exports Word formula fields. Check results after merging cells or reopening a converted file.
5. **Word tools → Sections** sets restart numbers, formats and section headers. Apply settings updates a listed break. New-page sections work best for restarts. Book layout uses its own trim and margins.
6. Click a picture to set wrap, text gap and DOCX position reference. Choose a left or right float for paragraph, margin or page anchors. Tight wrap uses an ellipse in Writer. Review positioning after conversion.
7. In **Review**, track changes or compare with a file. Expand Compare blocks to inspect and accept or reject contiguous groups of changed paragraphs and tables, including formatting differences. Text revision export retains supported inline styling. It still requires matching paragraphs.
8. **Book layout** saves reusable page designs in the current project, including trim, margins, facing headers and paper. Set Linked columns to two for automatic flow across equal-width columns. Use Linked text frames for a separate movable story.
9. On Windows, choose RGB, CMYK, PDF/X-3 or PDF/A-2b in Book layout. Omega bundles the separate Ghostscript command-line tool and default ICC profiles. CMYK conversion uses a generic profile. Ask the printer to confirm the output condition and validate final files before production. Conformance depends on the document, fonts and graphics.

The standalone scenario suite covers editing and reflow, masters, numbering, style inheritance, review, tables, PDF output and existing Sheets tools. Local Chromium also checks DOCX package preservation and exported XML. Run `node tests/desk.mjs` after building on Linux or `node tests/windows.mjs` after packaging on Windows.

## What's new in 0.19

### Import an Excel Power Pivot snapshot

On Windows, choose **Home → Import Power Pivot** and pick a trusted local XLSX or XLSM with an embedded model. Omega reads the binary xl/model/item.data stream on this device using [PBIXRay](https://github.com/Hugoberry/pbixray). The installer and portable ZIP include a private Python runtime and its dependencies. No separate Python or Microsoft Office installation, service or network connection is required to import a model.

Stored tables open as worksheets. Additional sheets list relationships, measures and calculated column metadata when available. Imported text stays literal, including expressions. To create a new analysis, select a table sheet and choose **Data → Data model**. Eligible tables start with a row-count measure and up to two active many-to-one relationships. Check the selected keys before creating the report.

This is a read-only snapshot of stored data. Changing sheets never writes back into the original binary model. Existing DAX definitions are available for review. Omega does not automatically execute them, refresh external connections or recreate the original PivotTables. Save the imported project locally with appropriate privacy controls. A workbook can contain hidden model data.

Supported imports have up to 64 tables, 512 columns per table, 250,000 cells including metadata and 24 MB of decoded JSON. The workbook and model stream must each be under 256 MB. Unsupported, malformed, password-protected or oversized models may fail. The reader times out after 90 seconds. Interactive reports accept 100,000 cells per source or lookup range. Output is limited to 50,000 cells.

### Standalone editing

- **VBA** supports variable arguments passed by reference, including the default parameter mode. ByVal creates an independent local value. Direct variable arguments share updates. Worksheet properties, arrays, objects and expressions are outside this reference support.
- **DAX** adds MEDIANX, PRODUCTX, GEOMEANX, ABS, INT, POWER, SQRT and MOD for numeric expressions.
- **Writer → Book layout** reads the first DOCX section's page numbering start and format. Select a decimal, Roman or alphabetic sequence. Printed folios and contents references use this sequence. DOCX export retains the first section settings. Independent section restarts remain unsupported.
- **Sheets** adds MINVERSE and MDETERM for numeric square matrices through 128 by 128, and PERCENTOF for range totals.

Builds fetch the embedded runtime archives listed in model-runtime.json and verify SHA-256 before extraction. Each package keeps its license in resources/model-reader. The Windows test downloads a checksum-pinned model fixture from PBIXRay's repository. The app itself reads only the selected local file.

## What's new in 0.18

These features run inside Omega without Microsoft Office. The Windows regression suite disables the Office launch command during the standalone scenarios.

### Run a worksheet module

In **Sheets → Formulas → VBA worksheet macros**, choose **Import VBA source**. Select a BAS text file or an XLSM workbook with a standard module. Select a module, review its source, choose **Preview macro**, inspect the edits and then choose **Apply macro**. The target is the active Omega worksheet. Loading a module never starts it or changes the original file.

```vb
Function Net(ByVal revenue As Double, ByVal cost As Double) As Double
  Net = revenue - cost
End Function

Sub Main()
  For i = 2 To 6
    Cells(i, 4).Value = Net(Cells(i, 2).Value, Cells(i, 3).Value)
  Next i
End Sub
```

The interpreter starts at Main or the first parameterless Sub. It supports local variables, Call, explicit ByVal parameters, function return assignments, Exit Sub and Exit Function. All calls share the preview operation limit. The module limit is 16,000 characters and call depth is limited to 16. Only source from the selected module runs. It does not load compiled VBA, implement the entire Office object model, run workbook events or support COM, user forms, external access. ByRef support for variables was added in 0.19.

### Analyze three tables

In **Sheets → Data → Data model**, configure the first lookup for row groups. Select **Second lookup** and enter its range including headings. Select the source foreign key under **Second many** and the unique lookup key under **Second one**. Choose a second lookup field in **Columns** to build a matrix. RELATED can read from either lookup inside a row expression. The report stores both relationships in the Omega project and validates keys at refresh.

Additional DAX functions include SWITCH, SELECTEDVALUE, MEDIAN, PRODUCT, TRUE and FALSE. For example, `Tier spend = SUMX(Sales, IF(RELATED(Tiers[Tier]) = "High", Sales[Spent], 0))` calculates spending for a linked tier. This model uses worksheet ranges. It cannot refresh Excel's embedded VertiPaq storage.

### Calculate and paginate

- SORTBY supports multiple sort keys and row or column vectors. ARRAYTOTEXT and VALUETOTEXT support concise and strict formats.
- Book layout keeps consecutive paragraphs marked Keep with next together when the following paragraph or first table group moves to a fresh page. Heading page references update with moved headings. Chains larger than a page can still split. Font metrics, page settings and complex document structures can cause differences from Word.

## What's new in 0.17

### Choosing how to open a file

- **Open file** imports an editable Omega project. Sheets warns when this would omit an embedded Power Pivot model. VBA projects remain inactive and are omitted from normal imports.
- **Edit a copy** retains embedded model and VBA parts when editing supported worksheet inputs or text runs. Refresh dependent calculations and model data in Excel. An unchanged binary model can still contain older values.
- **Open in Microsoft Office** on the Windows home screen opens an original local DOCX or DOCM in installed Word, or XLSX, XLSM or XLSB in installed Excel. Confirm only for trusted files. Word controls pagination and PDF output there. Excel handles native formulas, macros, DAX and Power Pivot according to your edition, installed components and security settings. Omega looks in standard Office 15 and 16 program folders including Microsoft 365 Click-to-Run. Office is optional and licensed separately. Save or export Omega edits first and select the resulting file if you want to open those edits in Office.

### Offline editing

- **Writer** imports and exports explicit paragraph widow control. Book layout measures rendered text lines to avoid splitting supported paragraphs with a single line on either page when the setting is enabled. Printer metrics and font substitution can still change pagination.
- **Worksheet macros** support multiline Select Case with lists, inclusive To ranges, Is comparisons, Case Else and End Select. Use Preview macro before applying changes.
- **Sheets** adds WRAPROWS, WRAPCOLS and EXPAND with optional padding. Use literal integer output dimensions, for example `=WRAPROWS(A1:A5,3,0)`.
- **Data model** adds ALL(Source) and REMOVEFILTERS(Source) for source-wide totals, plus HASONEVALUE, DISTINCTCOUNTNOBLANK, AND, OR, NOT, BLANK, ISBLANK and COALESCE. For example, `Share = DIVIDE([Revenue], CALCULATE([Revenue], ALL(Sales)))` compares a group to the entire source including rows outside the report filter.

The Windows regression run covers Omega's built-in calculations, layout and Office routing with simulated hosts. It does not verify an installed Office edition or run embedded VBA.

## What's new in 0.16

**Writer** keeps vertically merged rows together in Book layout, including overlapping groups. A group must fit on one page with any repeating headers.

**Sheets** adds TRIMMEAN, KURT and PERMUTATIONA. The worksheet macro preview now accepts Do While, Do Until, Loop While, Loop Until, Exit Do and Exit For. Preview stops at the interpreter limit and discards pending edits on failure. Embedded Office macros remain inactive.

**Data model** adds a field and value filter. Select a source value to restrict rows before grouping, splitting columns and calculating totals. Choose All values to remove the restriction. Saved Omega reports retain the selection for refresh.

Use FILTER to narrow a table in an iterator or CALCULATE. RELATED reads a column from the configured lookup table during row evaluation. For example, with a Sales table linked by customer ID to Customers, enter these measures in order.

```dax
Revenue = SUM(Sales[Budget])
Large = CALCULATE([Revenue], FILTER(Sales, Sales[Budget] > 200))
West = COUNTROWS(FILTER(Sales, RELATED(Customers[Area]) = "West"))
```

CALCULATE supports table filters within the current group. This implementation handles one lookup relationship and numeric measures. Native Excel Power Pivot model loading, arbitrary DAX context transitions and many-to-many relationships remain unsupported.

## What's new in 0.15

### Writer tables across pages

**Book layout** now splits simple top-level tables between complete rows. Use **Table tools → Repeat header** to repeat the heading on continuation pages. DOCX import respects both enabled and disabled repeat flags. Nested tables, merges crossing a header boundary, table footers and individual rows taller than the print area can still require manual splitting.

### Worksheet conditions

**Formulas → VBA worksheet macros** supports multiline If, ElseIf, Else and End If inside loops. Use one statement per line. Preview the result before applying. Try this example on Project Budget.

```vb
For i = 2 To 6
  If Cells(i, 3).Value > Cells(i, 2).Value Then
    Cells(i, 4).Value = "Over budget"
  ElseIf Cells(i, 3).Value = Cells(i, 2).Value Then
    Cells(i, 4).Value = "At budget"
  Else
    Cells(i, 4).Value = "Under budget"
  End If
Next i
```

### Pivot columns and row calculations

Open **Data → Data model** and choose **Columns** to split measures by a source field. For example, group sales by region and split them by customer. Row and grand totals recalculate each measure from the underlying records. Up to 40 column groups and 50,000 results are supported. Reports are refreshable Omega worksheets. XLSX exports contain the calculated cells.

DAX measures now support IF and five numeric row iterators. On Project Budget use A1:C6 with the following measures.

```
Remaining = SUMX(Budget, Budget[Budget] - Budget[Spent])
Large items = SUMX(Budget, IF(Budget[Budget] > 2500, 1, 0))
Average spent = AVERAGEX(Budget, Budget[Spent])
```

MINX, MAXX and COUNTX are also available. Use a single source table in each iterator. Nested iterators and external table expressions are unsupported.

New worksheet formulas include AVERAGEIFS, PERCENTRANK, PERCENTRANK.INC and PERCENTRANK.EXC. For example, `=AVERAGEIFS(B2:B6,C2:C6,">2000")` averages budgets for rows with more than 2,000 spent.

## What's new in 0.14

### Worksheet macros

Open **Sheets → Formulas → VBA worksheet macros**. In Project Budget, review the sample that subtracts spent amounts from budgets. Choose **Preview macro** to inspect the first 30 targets. **Apply macro** commits the batch and stores the source in the Omega worksheet. Save a named version first.

This is a bounded interpreter for pasted worksheet VBA. It supports one parameterless Sub, Dim, variables, arithmetic, text concatenation, For…Next with integer bounds, Range, Cells, Value, Value2, Formula assignments, ClearContents, NumberFormat, bold and italic. Read cells individually. Formula results recalculate after the batch. Locked cells and unsupported statements cancel the preview. There is no automatic execution, access to files, network or Windows automation, or execution of embedded VBA projects. Word VBA, events, forms and the full Office object model are unsupported.

### Relationships and DAX measures

Open **Sheets → Data**, enter a rectangle with a header row and choose **Data model**. Group by a field in that range, or choose another sheet and its range, select the matching many-to-one columns and group by a lookup field. Lookup keys must be unique and nonblank. Unmatched keys form a blank group. One lookup relationship per report is supported.

In Project Budget try A1:C6 with these measures.

```
Total = SUM([Budget])
Spent total = SUM([Spent])
Utilization = DIVIDE([Spent total], [Total], 0)
```

Choose **Create report**. Reopen **Data → Edit data model** on the report tab to recalculate after source changes. Totals evaluate against all input rows. Measures can use earlier measures, arithmetic, SUM, MIN, MAX, AVERAGE, COUNT, COUNTA, COUNTBLANK, COUNTROWS, DISTINCTCOUNT and DIVIDE. Limits are 100,000 cells per source range, 100 columns, 2,000 groups and 12 measures. Definitions persist in Omega projects. XLSX receives worksheet results. Native Power Pivot import is a snapshot. Native model authoring, complete DAX and live Power Query connections remain unsupported.

### Pagination and formulas

In **Writer → Word tools → Sections**, start a new page with different margins, columns or orientation. Standard PDF export uses the section settings. Continuous sections retain the current page dimensions. **Word tools → Pagination → Count printed pages** measures the desktop PDF. The editor estimate, book composition, Word pagination and PDF may differ.

Sheets adds PERCENTILE, QUARTILE and their .INC and .EXC variants, RANK, RANK.EQ, RANK.AVG, MODE, MODE.SNGL, FORECAST, FORECAST.LINEAR, INTERCEPT, NUMBERVALUE, XIRR, TOROW and TOCOL. Use single ranges for MODE. Array functions reserve the full input size and support up to 100,000 cells. XIRR requires matching numeric cash flows and Excel serial dates. Iteration can fail to converge.

After building, run `node tests/desk.mjs` on Linux with Chromium. The Windows stability workflow runs the same scenarios against the packaged Electron app using `node tests/windows.mjs`. These tests do not require Microsoft Office and do not certify Office parity.

## What's new in 0.13

### Keep the original Office package

Choose **Edit a copy** on Home to make targeted changes to a trusted DOCX, DOCM, XLSX, XLSM, PPTX or PPTM. Search for an original value, paragraph or cell address. Change text or numeric values and choose **Save edited copy**. Use a different filename. Changes in this dialog are temporary until saved.

- Writer lists separate text runs, including ordinary headers and footers. Word can split a sentence across several runs. Field results and content controls are excluded.
- Sheets edits stored text and numeric inputs. It skips protected sheets, formulas and rich text. Dates can appear as serial numbers. The workbook requests a full recalculation on open. Check links, validation, dependent formulas, pivot caches and data refresh in Excel.
- This mode rewrites changed XML parts and keeps unrelated package entries, including embedded media, model parts and macro projects. It does not execute or edit VBA. Existing macros, embedded objects and external links can still act when opened elsewhere. Use trusted files only. Encrypted and package-signed documents are unsupported. Limits include 64 MB compressed, 160 MB expanded and 5,000 entries.
- **Open file** continues to convert into a fully editable Omega project. That conversion can omit advanced Office content. Keep your original files.

### Writer pagination

Book layout respects paragraph page breaks, keeps lines together when they fit on a page and attempts to keep the next paragraph with its predecessor. Section markers support next, even and odd pages. The book uses one trim size and its own typesetting engine. Word's page count and line wrapping can differ.

### Sheets relationships and formulas

In **Data → Transform data**, choose **Left join** to keep every source row or **Inner join** for matched rows only. Choose the main key column, related worksheet, related range with headings, and the key column number within it. Duplicate keys return all matches. Blank keys are excluded. Text keys ignore letter case and surrounding spaces. Use **Append rows** for ranges with identical headings. Review the preview, load a new sheet and refresh from that sheet when input changes. The query remains in the Omega project. Excel export includes the results. These local operations do not implement Power Pivot, DAX or external connectors.

New functions include CONCAT, TEXTBEFORE, TEXTAFTER, XMATCH, HSTACK, VSTACK, CHOOSECOLS, CHOOSEROWS, TAKE and DROP. For TAKE and DROP use literal row and column counts. XMATCH supports exact, nearest and wildcard matches. Use 2 for wildcard match mode with * and ?, and ~ to escape them. Binary search modes require sorted data and do not accept wildcard mode. SORT supports sorting columns with its fourth argument. XLOOKUP exports multi-cell results as XLSX array ranges. Dynamic arrays have a 100,000-cell limit. Use a compatible Excel version for modern formulas.

Run `node tests/compatibility.mjs` after building to test targeted edits, page breaks, worksheet joins and saved formula results. The binary preservation test uses inert placeholders. Native Word, Excel, VBA execution and live model refresh are outside the automated checks.

## What's new in 0.12

### Writer

- **Word tools → Paragraphs** applies settings to one paragraph or a selection. Blank fields leave the corresponding settings alone. Use **Copy paragraph settings**, select a new passage and choose **Apply to selection** to reuse a layout. Set left and right indents, space before and after, alignment and line spacing. A left indent of 24 pt and a first line of −12 pt create a hanging indent. Word export uses native paragraph properties. The editing canvas approximates minimum line height as fixed spacing.
- **Review → Outline** moves a whole section up or down among neighboring headings of the same level. Promote or demote a heading together with its subheadings. The controls operate on top-level headings in the document body. Save a named version before reorganizing a manuscript.

### Sheets

- **Cells → Paste Special** copies a range to a destination on the current worksheet. Choose values, formulas and constants, formats, or contents with formats. Relative formula references follow the destination. Transpose swaps rows and columns. Skip blanks preserves destination values under empty source cells. Add, subtract, multiply and divide operate on numeric cells. Invalid targets cancel the batch. Use up to 20,000 cells and unmerge source and destination first.
- **Formulas → Goal Seek** searches for one numeric input to reach a formula result. In Project Budget, set B7 to 15000 by changing B2. Preview the proposed 3800 and choose **Apply solution** to commit. The solver uses up to 60 secant iterations. A solution is not guaranteed for discontinuous, volatile or non-numeric formulas. The resulting input and original formula are saved to XLSX.
- **Cells → Freeze above and left** pins rows and columns before the first cell of Range. Choose C3 for two rows and two columns, A2 for the top row, or B1 for the first column. New freezes support up to 8 columns and 20 rows. The view is saved in XLSX.

Run `node tests/officeTools.mjs` after building with Chromium, python-docx and openpyxl installed. The suite checks DOCX layout and chapter order, formula relocation, numeric solving, failed arithmetic paste, visible frozen headers and saved Excel views.

### Compatibility boundaries

Keep original Office files and compare exported copies before replacing them. The built-in editors convert documents to Omega's editing model. They do not execute embedded VBA, preserve every Word field, reproduce Word pagination exactly, or implement the full Excel function library, Power Query connectors or Data Model. See [the comparison](docs/Comparison.md) for details.

## What's new in 0.11

**Replace across worksheets.** Press Ctrl+H in Sheets or choose **Replace text** from workbook search. Enter the text and its replacement. Clear **All sheets** to work only on the current tab. Review the before and after text and uncheck cells to keep. **Replace selected** applies one batch of up to 200 cells. A blank replacement removes the matching text. Search is literal and replaces every match in each selected cell.

The preview includes plain text only. It excludes formulas, numbers and notes. Locked cells, generated query and pivot sheets, secondary merged cells, replacements beginning with an equals sign and edits that violate supported validation rules are skipped. Refresh derived sheets after editing their sources.

**Compare versions.** Save a named version before editing, then reopen **Versions** to review changes. Writer flags changes to typography, headers, footers and layout alongside text differences. Sheets reports changes to styles, number formats, notes and sheet settings. Slides identifies changes to objects, backgrounds, transitions and speaker notes. Video highlights timing, motion, media, captions and soundtrack changes. Slides and scenes are compared by position. The summary is selective and the worksheet preview is limited to about 100 differences.

See the [comparison with Microsoft 365, LibreOffice and Google Workspace](docs/Comparison.md). Run `node tests/productivity.mjs` after building to exercise the new controls.

## What's new in 0.10

This local preview adds eight tools. Keep the Omega project for further editing and export a separate Office copy for sharing. Windows installation and Microsoft Office rendering still need native testing.

### Writer

- Open **Word tools → Sections** to start a new section after a paragraph. Choose a continuous, next-page, odd-page or even-page break, orientation, margins and one to three columns. Check the exported DOCX in Word for final pagination. The continuous canvas and print view approximate breaks and do not reproduce section layouts.
- In **Equations**, choose an expression, fraction, root, power or subscript. Insert the result or select an existing equation to edit it. DOCX uses Office Math. Complex nested equations may flatten or be skipped on import.
- Open **Grammar** to review English suggestions and apply or ignore them individually. Local rules cover common mistakes such as repeated words, agreement, spacing and capitalization. Suggestions can be wrong, especially for names and technical terms.

### Sheets

- Under **Data**, enter a rectangular range with column headings and select **Transform data**. Add steps to clean, split, filter or sort values. Check the first eight output rows and load to a new tab. Edit and refresh from that tab after source changes. Refresh replaces the output including manual edits. The fixed source range supports up to 30,000 cells and 100 columns, with up to 30 steps.
- Choose median or a distinct number count when creating a pivot table. Use **Slicers** on the pivot tab to combine multiple selections within and across fields. Each field displays up to 500 choices. XLSX gets the results. The local transformation steps and slicers are specific to Omega projects and use workbook data only.

### Slides and Video

- In **Slides**, select an object to set entrance timing, a click group and an optional follow-up animation. Advance through groups in **Present** with a click or Right Arrow. Left Arrow steps back. Keep the Omega project for animation playback.
- Choose **Diagram** for a process, timeline, hierarchy, cycle or stairs. Enter three to six short labels, select a palette and optionally reveal items on click. PPTX contains editable shapes and text without a native SmartArt model or Omega animation sequence.
- In **Video**, select a scene before the last one. Try Iris, Blinds, Curtain, directional wipes, a dip to black or white, or Zoom through. Adjust blend duration and easing, then use **Show midpoint**. The blend is capped at half the scene duration. Open **Colour & keyframes** to adjust intermediate camera positions and incoming curves. Preview and MP4 use the same renderer.

After building, run `node tests/studio.mjs` with Chromium, Python, python-docx and python-pptx installed. The suite checks these tools including DOCX reimport, pivot values and editable PPTX objects.

## What's new in 0.9

- **Versions** works in Writer, Sheets, Slides and Video. Name the current version before making changes. Select a version to see a thumbnail and compare with the current project. **Open as copy** creates a separate project. The original stays unchanged. The most recent automatic recovery checkpoint also appears here. Delete individual named versions using the trash button. Deleting the project removes its history. Versions store full local copies, which can use substantial disk space for video projects. Export a separate Omega project for off-device backup. History itself stays on this device.
- **Writer → Word tools → Accessibility** identifies missing picture descriptions, skipped and empty headings, unclear link labels, tables without marked headings and broken bookmark references. Inspect each suggestion before applying it. Use the picture inspector to edit existing alt text. DOCX stores picture descriptions. Review now navigates all six heading levels. These checks do not certify accessibility.
- **Sheets → Ctrl+F** searches displayed values, formulas or notes on the active sheet or across the workbook. Match case or require the entire cell. Click a result to clear row filtering and go to the cell. The search shows up to 200 matches at a time.

Version comparisons focus on body text in Writer, cell contents including formulas in Sheets, and changed positions in Slides and Video. They omit formatting-only changes to text and cells, and project-wide movie settings. Text comparisons have size and time limits. Open a copy for a complete inspection.

Run `node tests/productivity.mjs` after building to check these workflows in Chromium with Python, python-docx and openpyxl. See [the feature comparison](docs/Comparison.md) for scope and limitations.

## Writer improvements in 0.8

In Writer, choose **Word tools** to open the advanced inspector. Use the regular inspector for page geometry, body text and default headers and footers. Heading styles now run from Heading 1 to Heading 6. The automatic contents list continues to use levels 1–3.

### Review copies for Microsoft Word

1. Choose **Revisions → Start tracking** before editing. You can also use **Review → Track changes** or open a DOCX containing tracked text changes.
2. Change wording within existing paragraphs. To make a separate Word review copy, enter a reviewer name and choose **Export tracked DOCX**. This file contains deleted material. Inspect it before sharing.
3. Reopen the copy and choose **Review** to inspect the differences, accept or reject individual changes, or restore the previous text. Regular DOCX export uses the current version and omits the comparison. Save an Omega project to keep the local review state.

The review copy reconstructs insertions and deletions from two versions. A single reviewer and new timestamps apply to the exported edits. Original revision metadata, moves, formatting changes and structural edits are unsupported. Changed paragraphs retain supported inline and paragraph formatting. The export requires matching paragraph structure and may reject changes within rich content. Imported text insertions and deletions become a local comparison. Complex revisions may be simplified. Keep the original Word file.

### Local mail merge

Use **Mail merge** to select a CSV or XLSX file. The first row on the first sheet must contain unique column names. Use a flat list of values with up to 500 recipients. Click a position in the document and choose a field. Repeat for other fields. The preview shows the selected record as plain text. Save one personalized DOCX or create a ZIP with numbered files up to 200 MB in total. The app does not send letters. Check comments, footnotes and document content before distribution.

The document stores field names. Recipient rows stay in memory while the panel is open. Reconnect the list when reopening a template. Regular DOCX export creates Word MERGEFIELD fields without a linked data source. Check numbers and dates in the preview, particularly when a spreadsheet depends on formula caches.

### References and pagination

Click a paragraph and add a named bookmark. Click a different paragraph and choose **Insert ref** beside the bookmark. To add a numbered caption below a paragraph, select Figure, Table or Equation and enter a description. Choose **Update references** after edits. Word receives bookmarks and REF and SEQ fields. In Word, Ctrl+A followed by F9 refreshes body fields. Partial bookmarks are expanded to paragraphs. Nested fields, special switches and multiple bookmarks in one paragraph may be simplified.

**Pagination** sets Keep with next, Keep lines together and Page break before on the selected paragraph. Use different first-page headers and footers to omit the first page number. Include page count adds the total alongside the page number. Check print preview or PDF for final pagination. The continuous editor estimates page boundaries. Book layout uses its own print settings.

Run `node tests/advanced.mjs` after building, with Chromium, Python, python-docx and openpyxl installed. The test generates DOCX and XLSX fixtures, verifies letter personalization, checks Word field and revision XML and rejects a change after reopening. These checks do not run Microsoft Word.

## Sheets improvements in 0.7

This release focuses on Omega Sheets. Choose Project Budget to explore the worksheet ribbon, or open a local file. Keep the original and save an Omega project before exchanging a workbook with another editor.

- **Cells** supports drag selection, Shift-click, copying a rectangle, Ctrl+D, a corner fill handle and numeric series with Shift. Drag a row or column divider to resize. Right-click a cell for range tools, AutoFit, first-row and first-column freezing, borders, banded rows and basic Excel table formatting. A range lock helps prevent accidental edits. It provides no encryption or Excel password protection.
- **Sheets** lets you rename, duplicate and reorder tabs. Duplicate copies formulas verbatim and omits table definitions, names and pivot links. Insert or delete a row or column on a simple sheet to adjust references. This resets the print area and auto-filter. For safety, structural operations are restricted on sheets with linked pivots, tables, names, locks, merges or charts.
- **Formulas** includes a searchable function list, formula bar suggestions, direct reference hints, error listings and workbook names for single rectangular ranges. Try `=SEQUENCE(5,2)`, `=UNIQUE(A2:A15)`, `=SORT(A2:B15,2,-1)` and `=TEXTJOIN(", ",TRUE,A2:A15)`. Leave space for the results. SEQUENCE dimensions use numeric literals. Some array functions reserve space for the full input range. The incremental engine reuses the workbook across edits. Large edits, imports and exports can still pause the interface.
- **Data** includes find and replace, text to columns, two-key sorting and duplicate removal within a rectangle. Select every related column. Use values for sorting and duplicate removal. Pivot summaries support a second grouping field, month, quarter or year grouping and percentages of the grand total. Dashboard adds a category selector, sort order and minimum and maximum metrics.
- **Charts** adds 23 floating chart presets, including combination, waterfall, radar and heatmap. Select a heading row with a category column and up to eight series. Move cards by the handle and resize from the bottom right. Chart settings include secondary axes and trend lines for applicable types. These charts live in Omega projects and can be exported individually as PNG. For an editable Excel chart use the separate worksheet chart menu.
- **Business** adds 12 editable sheets for invoices, quotations, purchases, sales, outstanding balances, inventory, profit and loss, cash flow, EMI, print costing, paper usage and financial years. Blue entries are examples. Check sample rates, assumptions, tax treatment and rounding before use. The GST worksheet illustrates calculations only.
- **Language** provides character palettes and digit conversion for Meitei Mayek, Bengali, Assamese, Manipuri in Bengali script and Hindi. Regional digits are text. Use Latin digits in calculations.
- **Print** supports a rectangular area, four paper sizes, orientation, repeat headings, page numbers, header, footer and fit-to-width. Preview estimates layout. Verify page breaks in the PDF. Printed tables are limited to 100,000 cells. Use an explicit area to include empty rows or columns. Floating charts are excluded.

### File exchange

XLSX is the primary exchange format. Supported additions include simple tables with distinct headings, workbook names, cached array results for selected functions, borders and print settings. Table creation replaces the current table definition on the active sheet. Basic imported tables are limited to 20,000 cells without totals. Structured references, advanced array expressions, external data, pivot caches, VBA and complex layouts may be omitted or give different results. Pivot summaries export as values. Save a separate copy and verify calculations in Excel before relying on them.

Open XLS and ODS for basic conversion. Export ODS for simple data and formulas. Names, charts, validation and advanced formatting can be lost. JSON import accepts an array of flat records or rows. XLSM is opened as a macro-free copy. Macros are never executed or preserved. There is no XLSM export.

After building, run `node tests/sheets.mjs` on Linux with Chromium, pdftotext, Python and openpyxl 3.1 or newer. This exercises XLS conversion, spill results, relative fill, recalculation, names, tables, print layout, a floating chart, template insertion, ODS exchange and XLSX reopening. It leaves a sample workbook and screenshots in its output directory.

## Writer improvements in 0.6

This build focuses on Writer. Import creates a local copy. Keep the original and save an Omega project before conversion. The Export menu offers DOCX, ODT, RTF, EPUB, TXT and PDF alongside the native project format.

### Writing and review

- Use the bottom bar for word count, character count, estimated reading time, rulers, zoom and Focus mode. Escape leaves Focus mode. The thumbnail rail renders up to five pages at a time. The continuous editor estimates page boundaries. Check Book layout or a PDF for the final page breaks.
- Select text with the mouse for a floating formatting toolbar. Typography & styles includes superscript, subscript, small caps, first-line indent, paragraph spacing and reusable paragraph presets. Saved styles apply direct formatting in this document. Font-dependent hyphenation and widow control depend on the print engine.
- Under Table tools, open Insert to choose up to 8 × 8 cells. Click a cell before editing. Merge right combines adjacent cells without discarding the text. Split cell creates blank cells beside the original. Repeat header marks the first row for printing. Sum above creates a recalculating total. Structural edits need a rectangular table.
- Use Graphics to create a labelled shape or an inline text box. Click a picture for width, wrap, rotation and crop. Rotation and cropping replace the embedded pixels. Keep a native backup. Graphics export to Word as pictures and text boxes simplify to ordinary text.
- Select text within one paragraph and open Review → Comments. You can add a comment, reply, resolve, reopen or delete. Word comments can attach to a shorter range on import. Review → Track changes compares text with a snapshot. Accept or reject one text difference or the whole comparison. Reject all restores the original content. Comparing another file uses its text as the baseline. Word exports contain the accepted or currently visible text and comments. Use the separate review export in version 0.8 for Word text revisions.
- Language & input selects the document language and body font. Use the character buttons for Meitei Mayek, Bengali, Manipuri in Bengali script, Assamese and Hindi. Selected digits can convert among four scripts. Unicode normalization uses NFC. Windows keyboards are recommended for longer text. English spelling can remember exceptions per project. Indian-language dictionaries, full grammar analysis and automatic transliteration are not included.

### Book production

Choose Book layout and select Custom to enter trim dimensions from 100 to 450 mm. Click outside a dimension to apply it. Use top-level Heading 1 paragraphs for chapter navigation, reordering and running headers. Preflight checks for low-resolution pictures, missing bleed, long running text and booklet padding. It cannot certify printer readiness.

Crop marks add a 6.35 mm strip around each page. Booklet order adds blank pages to a multiple of four and places two pages on each sheet side in folding order. Print the PDF at actual size on sufficiently large paper. Test the duplex direction on one sheet before printing the full run. Disable booklet order for single pages and for commercial printers handling imposition. RGB is the default. Check converted files against your printer’s specification.

### File exchange limits

DOCX is the preferred editable interchange format. Check conversion warnings for mixed sections, comments, equations and embedded objects. The first section uses the document layout. Later sections support a subset of Word settings. Native shapes, dates and authors of revisions, multilevel numbering, style inheritance and complex fields may change. ODT and RTF are basic text exchange options. They omit pictures and advanced formatting. Import of unencrypted Word 97–2003 DOC attempts to extract main story text only. A DOCX conversion is preferable. Reflowable EPUB uses headings for navigation and supports embedded PNG and JPEG. Proofread before distribution.

For additional regression checks on Linux, install Pandoc as well as the dependencies listed below. After building, run `node tests/writer.mjs`. This exercises selected editing and conversion workflows, including a synthetic binary Word fixture. Run `node tests/long-writer.mjs` for a 1,000-paragraph save, reopen and recovery test. Native Windows and Microsoft Office application validation are still required.

## Features introduced in 0.5

### Writer and Word files

Use Ctrl+F or Ctrl+H to find and replace text. Search can match words split across differently formatted runs in the same paragraph. Choose Match case for exact capitalization. Replacing text across runs may change the formatting of the replacement.

Click a table cell and open Table tools to add or remove rows and columns in rectangular tables. Select text before applying a hyperlink. The toolbar also adds numbered lists, justified paragraphs, highlighting, strikethrough and manual page breaks. Page breaks appear as a dashed line in the continuous editor. Use the Orientation menu for landscape and portrait, then open Individual margins to set each side separately.

DOCX import and export now handle common direct font formatting, paragraph alignment, links, ordinary footnote text, page breaks and page geometry. Update fields in Word to refresh automatic contents. Complex numbering, mixed page sections, theme inheritance, tracked Word revisions and footnote formatting can still change. Only A4 and Letter are supported by the standard Writer page controls.

### Sheets and Excel files

Choose Format range and enter a rectangle such as B2:D20. Apply bold, italics, underline, alignment, fills, text colours or numeric formats. Date entry accepts ISO dates such as 2026-04-30. Use Text for identifiers. Dates use Excel serial values for calculations. Rupees uses Indian digit grouping in the editor. Select a blank range or one with a value only in the top left to merge. Select a merged cell to unmerge. Use Cell note to inspect or change a classic Excel note. The corner marker identifies a note.

Excel export retains common cell types, classic note text and authors, direct borders and alignment, hyperlinks, merge ranges, frozen panes, hidden column settings, row heights, filter ranges and basic print settings. Some settings are preserved for Excel only. In particular, hidden data can be visible inside Omega Office. The editing grid shows multi-row merges as a header with protected cells below it. Sorting is blocked on merged data rows. Range formatting supports up to 20,000 cells and new merges up to 10,000 cells.

### Interoperability checks

After building, run `node tests/interop.mjs` in the same Linux test environment used for the main suite. It makes independent DOCX and XLSX fixtures with python-docx and openpyxl, edits them through the production renderer, then reads the exports with the same independent libraries. This verifies specific features and does not establish full Microsoft Office compatibility. Keep originals and a native .omega backup.

## Features introduced in 0.4

- In Writer, open **Review** for the heading outline, automatic contents, footnote sources and offline English spelling. Track changes compares text with a starting snapshot. Accept all keeps the edits, and Reject all restores the starting document. DOCX includes the final text, a contents field and footnote references. Update fields in Word to refresh the contents. Word revision history and bibliography databases are outside this preview.
- **Book layout** composes a one- or two-column book with facing pages, mirrored margins, master headers, folios and page footnotes. Heading 1 starts a chapter. Choose a trim, bleed and paper colour, then inspect the PDF before printing. The desktop exporter sets TrimBox and BleedBox. The CMYK and PDF/X presets use a generic profile. Large unsplittable blocks may require resizing.
- **Sheets** addresses 16,384 columns with a virtualized grid, editable Excel charts and sortable pivot summaries with totals. Try XFD1048576 in the address field. Memory use still depends on the number of stored cells, formulas and media.
- **Slides** has a basic slide master for a shared background, footer, colour and numbering. Master details become ordinary objects and backgrounds in PPTX. Add an MP4 with Video, then use playback controls in Present. Static exports and Create Video use the poster. Presenter view opens a separate notes window on the other monitor when available. Put the main window on the audience display first. Use the arrows to advance or Escape to end.
- **Video** supports draggable trim edges. Open Colour & keyframes for brightness, contrast and saturation. Move the playhead inside the scene, add a keyframe and adjust its position and zoom. Choosing another motion preset clears intermediate keyframes. Green screen removes dominant green from an overlay video. Adjust Threshold to control removal.
- **Home** shows animated slide and movie previews on hover. Offline Noto fonts include Meitei Mayek, Bengali, Devanagari, Gujarati, Gurmukhi, Kannada, Malayalam, Odia, Tamil and Telugu. Use the appropriate Windows Unicode keyboard. For consistent appearance on a machine without those fonts, use PDF. Office recipients may need the same fonts installed.

## Using Omega Office

Before upgrading, export important projects as .omega files. This version adds a recovery store to the local database. Earlier versions may be unable to open the upgraded profile. Only open trusted files.

The four projects on Home are editable examples. Choose an application card for a blank file or a template for a fresh copy. Click the project name at the top to rename it. The Home button returns to the library. Use the star on a project to add it to Favourites. Appearance follows Windows until you change it in Settings.

Projects autosave in the current user's local Electron profile using IndexedDB. Opening an external file imports a copy. Closing a tab keeps that copy. Use **Ctrl+S** or **Export → Omega project** for portable .omega backups with embedded media. Keep backups outside the application folder. Deleting the app profile clears its library. The save status confirms when a local write completes. Before the first edit and again on the next edit after a minute, Omega Office saves a checkpoint of the preceding content. Recover opens that checkpoint as a new project. Deleting a project also deletes its checkpoint. If the editor process crashes, Omega Office tries to reopen Home. Changes still being written might be lost. Original Office files stay untouched unless you choose to overwrite one in the Save dialog.

- **Writer** supports text, headings, lists, basic formatting, images and simple tables. Use the right panel for margins, colour and size. Export DOCX, plain text or PDF. Choose one, two or three columns. Add running headers and footers in the sidebar. Click an image to choose left, right or inline wrapping. Select A4 or US Letter, page margins, body font, point size, line spacing, tracking and page numbers. The page navigator approximates pagination. DOCX export includes basic tables, headings, common text styling and numbered footers.
- **Sheets** supports formulas such as `=SUM(B2:B6)`, multiple sheets, row filters, sorting on the selected column with a fixed header, bold and cell fill. Paste tab-separated data. Choose Functions to insert a formula example in the selected cell, then adapt its ranges in the formula bar. Pivot table groups rows under row 1 headers. Set the last row to exclude any totals. Choose row and optional column groups, a measure and an aggregation. Refresh pivot rebuilds the generated sheet from the source and replaces any manual edits there. Choose Bar, Line or Pie to configure up to 1,000 rows of chart data. Bar and Line can compare a second series. Bar, line and pie charts export to XLSX as editable charts linked to sheet cells. Pivot results export as values. CSV exports the active sheet. Excel export preserves formulas, number formats, imported column widths, frozen view settings and selected cell styles. Sheets addresses A1 through XFD1048576. Enter a cell address above the worksheet and press Enter. The scrolling grid draws only a window of rows and columns. Sparse sheets store only populated cells. A dense million-row dataset has not been tested. Large imports, formula ranges, printing and exports still depend on available memory.
- **Rules and dashboards** use row 1 as the heading. Select a cell and open Rules for a numeric range or allowed list and a conditional fill. XLSX export writes basic validations on populated cells and numeric conditional formatting for the column. Dashboard groups the filtered rows by a chosen label, computes total, average and count, and charts the ten largest group totals. Dashboard skips labels such as Total, Subtotal and Grand Total by default. Clear the checkbox to include them. Use the pivot range to exclude total rows separately.
- **Slides** uses a 16:9 canvas. Drag items to position them and edit the selected text in the inspector. Drag slide thumbnails to reorder. Choose a slide transition, select an object, and choose its entrance, start delay and duration. Present plays the sequence. Duplicate a slide and reposition its objects to use Move. It matches objects by stacking order and type on the previous slide. To animate individual objects choose a different transition and use entrances including Arc or Spin. Speaker notes are editable and included in PPTX. Move exports as Fade. Navigate with the arrows, space or Escape. Fade, push, wipe, zoom and cut are mapped to PPTX transitions. Object animations are stored only in .omega. Export PNG for the current slide, PPTX or PDF for the deck. Create Video makes a separate movie with rendered copies of the slides.
- **Video** accepts PNG, JPEG, WebP, PPTX and supported MP4 and WebM clips. Choose Add media. For video, set Trim in, Trim out, Speed and Clip audio. Scrub within a clip to Split at playhead. Add Overlay inserts another video above the main sequence at the current time. Select each overlay to adjust start, position, width, opacity, trim, speed and volume. Later overlays appear above earlier overlays. The main sequence determines the total length. Overlays and titles keep their absolute start times after a reorder. Drag the timeline thumbnails to reorder them. Motion presets include pans, zooms, a diagonal move and a static frame. Choose Edit frames, select Start or End, zoom and drag inside the corresponding frame. Drag the corner to adjust zoom. Choose Done to preview. Dissolve and slide transitions use up to the final 0.6 seconds of a scene. Add a looping MP3 or WAV soundtrack and a separate, non-looping narration track. Adjust their levels independently and set the narration start in seconds. Add multiple timed text overlays with + Title, then choose the title to adjust its position, size, colour and timing. Projects embed media, so short clips work best. Unsupported clip audio can be silent. Full-length productions can exceed local storage or memory, especially during the audio mix. Choose 720p, 1080p or 4K UHD and Export MP4. 4K uses 3840 × 2160 landscape, 2160 × 3840 portrait or 2160 × 2160 square. The export uses 30 fps H.264 and optional AAC. Leave the app open until it finishes.

## Compatibility

This release supports a subset of Office formats. Keep original documents. Complex layouts, embedded objects, advanced styling, charts, slide masters, animations, macros and some formula types do not round-trip. The importer simplifies complex tables, automatic numbering, themes and typography. Excel pivot caches are not imported. Chart import supports one basic bar, line or pie chart per sheet with simple cell ranges. Native Omega projects retain the editor state. Slides use fixed layouts and require manual line breaks. Very large media projects can exhaust memory or local storage. The Windows install, native file dialogs, printing and interoperability with Microsoft Office need testing on Windows.

## Build and test

Use Node.js 24, npm and 7-Zip. Put 7z on PATH or set SEVENZIP to its executable path. Run `npm ci`, then `node prepare.mjs` to fetch and checksum Ghostscript, the data model runtime and the Windows encoder and generate third-party notices. Run `npm start` for Electron or `npm run win` on Windows to produce an NSIS setup. Building requires network access for dependencies. The installed app works offline. On Linux the desktop runtime uses FFmpeg from PATH.

Run `npm run build` for TypeScript checking and the production renderer. Run `npm test` on Linux with Chromium, ffmpeg and ffprobe installed. The 4K media test needs enough memory for full UHD frames. Set CHROME to override /usr/bin/chromium. The integration test hosts the renderer locally, exercises the editors with Playwright and uses a test dialog adapter to run the desktop encoding handlers. It leaves screenshots and sample exports in a temporary directory. The test does not launch Windows. On Windows, build with npm run win and run node tests/windows.mjs to check startup, forced renderer crash recovery and persistence with a temporary profile. The included manual Windows workflow runs this smoke test on a Windows runner. It has not been run in the Linux build environment.
 
For independent Office checks, use Python with python-docx, python-pptx and openpyxl installed. Run `python tests/office.py <directory>` with the output directory shown by the integration test.

For the cross-built installer use the checked Electron 42.11.18 win32-x64 archive matching node_modules/electron/checksums.json. Extract to a clean directory and run `npx electron-builder --win --x64 --dir -c.electronDist=/absolute/path/to/electron --publish never` after the preparation and build steps. Set MAKENSIS to the NSIS 3 compiler and NSISDIR to its distribution root. Run `node installer.mjs` to wrap release/win-unpacked. The custom installer creates per-user shortcuts and an uninstall entry. Uninstall preserves the profile.

## Artwork and licensing

Run `node icons.mjs` to regenerate the original SVG, PNG and ICO icon families. All sample illustrations are generated locally. No Microsoft Office installation, cloud account, telemetry service or remote fonts are required.

Omega Office source is licensed under GPL-3.0-or-later. See LICENSE and THIRD-PARTY.txt. HyperFormula 3.1.0 uses its GPLv3 option. Electron includes its own Chromium notices. FFmpeg is a separate executable from ffmpeg-static b6.0. Review the third-party licenses, collect and provide the exact corresponding third-party sources and build scripts, and check applicable codec distribution requirements before public binary redistribution. The self-signed v1 Windows release includes source archives for [HyperFormula 3.1.0](https://github.com/handsontable/hyperformula/tree/3.1.0) and [FFmpeg 6.0](https://github.com/FFmpeg/FFmpeg/tree/ea3d24bbe3c58b171e55fe2151fc7ffaca3ab3d2). See the [FFmpeg Windows configuration](docs/FFmpeg-build.txt) and [upstream distribution](https://github.com/eugeneware/ffmpeg-static/releases/tag/b6.0). The combined app uses GPLv3 because HyperFormula uses GPL-3.0-only. Component licenses are listed in [THIRD-PARTY.txt](THIRD-PARTY.txt).
