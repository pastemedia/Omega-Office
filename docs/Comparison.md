# Omega Office 0.30 compared with other office suites

This comparison covers everyday tasks. Omega observations come from the project implementation and regression tests. The other columns describe established product capabilities. They are not performance measurements or results of running identical documents through each suite. Microsoft features vary by platform and license. Google Workspace assumes its web editors and associated services.

| Task | Omega Office 0.30 | Microsoft 365 desktop | LibreOffice desktop | Google Workspace |
| --- | --- | --- | --- | --- |
| Work without a connection | Local editors and storage, no account | Installed desktop editors, license requirements apply | Local open-source editors | Offline setup for supported files and browsers |
| Review an earlier draft | Named local versions, text and layout summaries, cell styles, slide and scene changes, open as copy | Version history for OneDrive or SharePoint files | File versions and document comparison | Cloud history, named versions, restoration and collaborators |
| Review and exchange DOCX | Comments, block comparison, styled text revision export for matching paragraphs, mail merge, paragraph spacing and indents, outline reordering, section breaks and five equation templates | Native Word revision tracking, sections and advanced fields | Writer tracks changes, compares documents and supports mail merge | Suggestions, comments and live coediting |
| Check document accessibility | Five groups of issues with fixes, including DOCX picture descriptions | Accessibility Checker with broader rules and guidance | Writer accessibility check and PDF/UA export options | Alt text and screen reader support |
| Search across sheets | Find values, formulas and notes. Preview selective plain-text replacements in batches of 200 | Find All with workbook scope, filters and format criteria | Calc Find and Replace can search all sheets | Sheets can search all sheets and formulas |
| Analyze larger datasets | Standard module import, worksheet procedures, DAX filters and two related lookups, filtered pivot columns, Goal Seek, Paste Special, multi-row and column freezing, local joins, append and range transformations, pivot summaries and slicers, dashboards and charts | Power Query, data model and PivotTables | Calc pivot tables and Solver | Collaborative spreadsheets and connected data services |
| Present | Editable diagrams, click groups, timed effects, notes and presenter view | PowerPoint with advanced animation and media | Impress with master slides and transitions | Slides with live collaboration |
| Create a slideshow movie | Built-in photo, slide and clip timeline, camera keyframes, easing, transitions, music and MP4 | PowerPoint recording and video export, Clipchamp editing | Impress for slides, separate editor for comparable movie workflows | Slides and Google Vids where available |

## Writer tables and themes

Writer resolves common Word theme colors and Latin font references and supports separate borders on each cell edge. Writer exports linked Latin text, theme colors and supported conditional table fills as Word theme and style references. Border rules become explicit formatting. Oversized plain text rows can continue across book pages. Microsoft Word retains editable theme and table style definitions across structural edits.

## Writer publishing

Book layout supports direct plain paragraph and formatted run edits, editable imported paragraph and character style hierarchies, inherited Word pagination settings, two linked columns, a separate story in movable linked frames, section folios, reusable masters and local CMYK, PDF/X-3 and PDF/A-2b conversion. The original-file reviewer can resolve simple Word insertions, deletions and formatting changes in body text, headers, footers and notes while retaining pending metadata. Original-layout copies support matching paragraphs across multiple text runs. In ordinary conversions Word layout, imported flow objects and tracked revision metadata can differ. Validate the final PDF against the target printer or archive requirements.

## Statistical analysis

Sheets supports grouped TOPN with secondary ordering, RANKX with an explicit target, ISEMPTY and compound DAX predicates. Sheets provides linear and exponential regression, frequency counts, and grouped variance, standard deviation and percentile measures. Regression requires independent numeric predictors. The local DAX evaluator covers a subset of Power Pivot expressions.

## Standalone Power Pivot import

Omega reads supported Excel binary models into worksheet snapshots through bundled PBIXRay. Use Import Power Pivot for stored rows and metadata. Use Edit a copy to preserve the unmodified model inside a copy of an original workbook. Excel remains necessary for native model authoring, connection refresh and full DAX compatibility.

## Optional Microsoft Office integration

On Windows, Open in Microsoft Office routes an original local file to installed Word or Excel after confirmation. This is a separate desktop application. Native VBA, Power Pivot refresh, full DAX evaluation and Word rendering depend on that installation. The offline Omega engines continue to support subsets.

## Interchange limits

- Sheets calculates all 12 Excel database functions using field names or positions and header-based criteria. Calculated criteria with unrelated headers remain unsupported.
- Sheets can preview active-sheet VBA range loops, With blocks, typed range arguments and eight worksheet aggregates offline. The interpreter handles a subset of VBA and does not run workbook events or automate other applications.
- Edit a copy keeps unrelated package entries when changing individual Word runs or workbook inputs. Sheets can import standard module source separately for manual preview. Embedded model refresh and automatic macro execution remain unsupported.

- Word supports complex page layouts and equations beyond the templates available in Omega. Verify final pagination in Word.
- Excel keeps native queries and interactive pivot controls in a workbook. Omega saves its refresh steps and slicers in the local project. XLSX receives the results.
- PowerPoint has native SmartArt and a richer animation timeline. Omega exports diagrams as individual text and shape objects. Keep the Omega project for click sequences or share a rendered video for fixed playback.

## Practical choices

- Choose Omega for private local projects, repeat business documents, and turning presentations into videos on Windows.
- Keep Word and Excel available when a customer requires exact Office layout, VBA, native pivot caches, advanced revision history or complex data connections.
- Consider LibreOffice for cross-platform desktop editing and ODF-centric workflows. Consider Google Workspace for simultaneous editing and shared history.

## Remaining priorities

1. Build a larger interoperability test collection with Word, Excel and PowerPoint documents. Include multi-section layouts, tracked changes, table references, linked charts and slide masters.
2. Expand accessibility testing to keyboard navigation, screen readers, contrast, reading order and tagged PDFs.
3. Extend replacement to reviewed formula edits. Support comparison across reordered slides and scenes.

## Product documentation

- [Microsoft version history](https://support.microsoft.com/en-us/office/view-previous-versions-of-office-files-5c1e076f-a9c9-41b8-8ace-f77b9642e2c2)
- [Excel Find and Replace](https://support.microsoft.com/en-us/office/find-or-replace-text-and-numbers-on-a-worksheet-0e304ca5-ecef-4808-b90f-fdb42f892e90)
- [LibreOffice file versions](https://help.libreoffice.org/latest/en-US/text/shared/01/01190000.html)
- [Google Docs, Sheets and Slides version history](https://support.google.com/docs/answer/190843?hl=en)
- [Google Sheets search](https://support.google.com/docs/answer/62754?hl=en)
