# Omega Office 0.134 standalone review

This review follows the [original 15 goals](Progress-0.39.md). The benchmarks are Word pagination, Excel calculation and data workflows, PowerPoint presentation behavior and reliable offline Windows editing. The checks below are examples in the tests directory. They establish behavior for particular cases. They cannot establish full Microsoft Office compatibility.

| Goal | Evidence to reproduce | Remaining limitation |
| --- | --- | --- |
| 1. Word layout | chapterOpenings and facingPages exercise chapter headers, footers and facing pages. | Floating content and different font metrics can shift line and page breaks. |
| 2. Excel formulas | groupBy, groupLevels and trimRange cover grouped calculations, subtotals and range trimming. | Some Excel functions and combinations of array expressions remain unsupported. |
| 3. Large workbooks | largeSheet compares incremental edits and undo with recalculation over 25,000 rows. | This measures correctness for one workload. Large workbooks still need memory and latency benchmarks. |
| 4. Presentations | morphSlides covers named object matching and PPTX Morph settings. | Complex masters and grouped drawings can render differently. |
| 5. Analysis | pivotReport and groupReport exercise summaries and grouped fields. | Advanced pivot layouts and external caches need broader round-trip tests. |
| 6. VBA | macroDictionary and macroNavigation cover dictionary operations and navigation in the standalone interpreter. | No complete VBA runtime or general COM integration. |
| 7. Queries and models | modelCopy checks preservation of a Power Pivot model. daxModifiers checks changes to filter context. | Preserving a source model does not provide native binary model authoring, full refresh, M or DAX coverage. |
| 8. Printing | sectionCounts checks page totals within sections in desktop PDF output. | Font substitution and different print drivers can change pagination. |
| 9. Ribbon | slidesRibbon and coverage39 exercise commands with actual slide content. | Some desktop Office commands and dialogs have no equivalent. |
| 10. Recovery | recovery and libraryBackup cover damaged data, failed writes and selective restore across four editors. | Backups are manual, unencrypted and limited to 128 MiB per file. |
| 11. Templates | templates and libraryBackup check independent copies and transfer of personal templates. | The built-in gallery is small. |
| 12. Slideshow and video | rehearsal and modernTransitions cover timings and effects. The Windows suite checks MP4 output. | Presentation effects and interactive cues can differ in exported video. |
| 13. Proofing | coverage39 exercises offline spelling in English, French and Spanish. | Language coverage and grammar checking remain limited. |
| 14. Distribution | previewPackage and updates check preview packaging and update handling. | A self-signed preview can trigger Windows warnings. Updates require user action. |
| 15. Compatibility | compatibility and coverage39 supplement round trips with independent fixtures. | More real business files and visual comparisons against desktop Office output are needed. |

## Recovery drill

Save changes and close other editing windows. From Home choose **Backup & restore**, select projects and templates, include versions if needed and save to another drive. Open the file from the same dialog, review the project names and version counts, then restore a selection. Check the restored copies and open a previous version before retiring the old device.

Back up the original source files separately. This archive contains saved Omega projects and optional history. It excludes app settings and separately opened source packages. The checksum detects accidental changes. Only open trusted archives because anyone can recalculate the checksum.
