# Omega Sheets 0.36 ribbon

The ribbon works offline. Its nine tabs organize the commands below. The shortcuts beside the tabs open detailed panels. The address box accepts A1 addresses and rectangular ranges such as B2:B10. Enter or ✓ commits a formula, Escape or × cancels it, and leaving the formula bar commits it. Drag the lower edge to expand the formula bar.

| Tab | Available | Scope |
| --- | --- | --- |
| File | Open, save XLSX or Omega project, preview and print settings | Keep an Omega copy for floating charts, macros and model work. |
| Home | Copy and paste values, Paste Special, two-click Format Painter, font and size, borders, font and fill colors, alignment, Wrap Text, Merge & Center, number formats, rules, tables, notes, AutoSum, sort, filter and workbook search | Copy values stores a local block. Use Ctrl+V for an external clipboard. Formatting covers up to 20,000 cells. Wrap height is estimated. AutoSum totals a single column into an empty destination. |
| Insert | Tables, eight chart shortcuts, larger chart gallery, worksheet chart menu, notes and printed headers and footers | For floating charts select a heading row, labels and up to eight numeric columns. Floating charts remain in Omega projects. Use the worksheet chart menu for linked XLSX bar, line and pie charts. Pictures, maps, native sparklines, timelines and embedded objects are missing from this tab. |
| Page Layout | Paper size, orientation, print area, preview, repeat top row, fit to width, gridlines and headings | Gridlines and headings are session display choices. No full Excel theme designer or page break editor. |
| Formulas | Function browser, six common function lists, AutoSum, names, formula audit, show formulas and macro tools | Category menus insert the opening of a formula. Calculation is automatic. No complete Excel function catalog, watch window or dependency arrow overlay. |
| Data | Query and model panels, sort, text filter, split columns, remove duplicates, validation and Goal Seek | Local transformations and supported model operations only. No full Power Query or DAX engine. |
| Review | Workbook counts, script tools, previous and next note, editing and deletion, local range locks | Notes are cell comments. Locks help prevent accidental changes. No encrypted workbook protection or shared review. |
| View | Normal view, print preview, gridlines, headings, formula bar, zoom, freeze panes, sheet switching and macros | No independent spreadsheet windows, custom view manager or split scrolling. |
| Help | Keyboard shortcuts and selected range size | No online help service. |

The formula bar also carries the original function presets and pivot tools. Pivot reports expose refresh and slicer commands. The test in tests/sheets27.mjs opens every tab, toggles gridlines, formats a range, checks AutoSum, cancels and confirms formula edits, switches formula display, chooses a logical function and reads the exported XLSX with ExcelJS. It does not test every ribbon command or certify Excel parity.
