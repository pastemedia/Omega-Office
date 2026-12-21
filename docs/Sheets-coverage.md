# Omega Sheets 0.39 ribbon

The ribbon works offline. Its nine tabs organize the commands below. The shortcuts beside the tabs open detailed panels. The address box accepts A1 addresses and rectangular ranges such as B2:B10. Enter or ✓ commits a formula, Escape or × cancels it, and leaving the formula bar commits it. Drag the lower edge to expand the formula bar.

| Tab | Available | Scope |
| --- | --- | --- |
| File | Open, save XLSX or Omega project, preview and print settings | Keep an Omega copy for floating charts, macros and model work. |
| Home | Copy and paste values, Paste Special, two-click Format Painter, font and size, borders, font and fill colors, alignment, Wrap Text, Merge & Center, number formats, rules, tables, notes, AutoSum, sort, filter and workbook search | Copy values stores a local block. Use Ctrl+V for an external clipboard. Formatting covers up to 20,000 cells. Wrap height is estimated. AutoSum totals a single column into an empty destination. |
| Insert | PNG and JPEG pictures, icons, screenshots, shapes, diagrams, line, column and win/loss sparklines, tables, eight chart shortcuts, larger chart gallery, worksheet chart menu, notes and printed headers and footers | For floating charts select a heading row, labels and up to eight numeric columns. Floating charts remain in Omega projects. Use the worksheet chart menu for linked XLSX bar, line and pie charts. Illustrations export as pictures. No interactive maps, native SmartArt, 3D, date timelines or embedded OLE objects. |
| Page Layout | Picture selection, position, width and ordering, paper size, margins, orientation, print area, preview, repeat top row, fit to width, gridlines and headings | Separate gridline and heading print choices are stored in XLSX. Display choices apply to the session. No full Excel theme designer or page break editor. |
| Formulas | Function browser, six common function lists, AutoSum, names, precedent and dependent tracing, live watch window, formula errors, show formulas and macro tools | Category menus insert the opening of a formula. Calculation is automatic. No complete Excel function catalog, step-through formula evaluator or manual calculation mode. |
| Data | Query and model panels, sort, text filter, split columns, remove duplicates, validation and Goal Seek | Local transformations and supported model operations only. No full Power Query or DAX engine. |
| Review | Workbook counts, script tools, previous and next note, all notes pane, editing and deletion, local range locks, sheet protection, editable ranges and workbook structure protection | Notes are cell comments. Locks help prevent accidental changes. No encrypted workbook protection or shared review. |
| View | Normal view, print preview, gridlines, headings, formula bar, zoom, freeze panes, sheet switching, hide and unhide sheets and macros | No independent spreadsheet windows, custom view manager or split scrolling. |
| Help | Keyboard shortcuts and selected range size | No online help service. |

### New commands and file limits

Each sparkline uses a blank destination and one same-sheet range of 2 to 2,000 cells. Choose an existing sparkline cell and click a sparkline type to edit its settings. Clear sparklines works on the selection. Up to 5,000 are supported per sheet. XLSX import reads common single-row and single-column references. Group scaling, date axes, hidden cell options and custom point markers are not preserved.

Pictures are anchored to cells. Each sheet supports up to 200 PNG or JPEG images, each up to 12 MB. Sizes and positions from other apps are approximate, especially offsets and two-cell anchors. Grid pictures depend on the anchor cell being visible. Print preview fits pictures to the table. Remove linked graphics before structural row and column edits.

Trace results use the calculation engine. The results panel lists up to 100 references, and arrows connect up to 40 visible targets on the current sheet. For ranges, arrows point to the first cell. Use the list to reach other sheets. Watches track worksheet names and cell addresses while the workbook is open. Recreate them after renaming or restructuring sheets.

The Windows scenario checks a changing watched total, both trace directions, all three sparkline types, print preview, XLSX print settings and a shared picture and chart drawing after reopening.

The formula bar also carries the original function presets and pivot tools. Pivot reports expose refresh and slicer commands. The test in tests/sheets27.mjs opens every tab, toggles gridlines, formats a range, checks AutoSum, cancels and confirms formula edits, switches formula display, chooses a logical function and reads the exported XLSX with ExcelJS. It does not test every ribbon command or certify Excel parity.

## Review and View in 0.38

Use **Allow edit ranges** on a selection of up to 20,000 cells. Apply it again to remove the exception. **Protect sheet** permits value edits in marked inputs while blocking worksheet formatting and structural edits. **Protect workbook** keeps sheet names, order, visibility and membership fixed. Protection settings, individually unlocked cells and hidden tabs travel with XLSX. Local range locks are separate. Keep one tab visible. Very hidden worksheets stay out of the Unhide menu.

These controls guard against mistakes. They do not restrict access to data or encrypt files. Password creation and verification, per-user permissions, inherited row or column permissions and Excel's individual action permissions are unsupported. Keep the original for complex protection configurations.

**Statistics** lists filled cells, formulas, notes, pictures and tables per sheet. **Check accessibility** lists missing picture descriptions and merged ranges. Set picture descriptions under **Page Layout → Arrange**. **Zoom to selection** uses the available grid area at 50–200% zoom. Clear filters first.
