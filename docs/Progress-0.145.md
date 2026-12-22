# Omega Office 0.145 standalone review

This review follows the [15 original improvement areas](Progress-0.39.md). It compares selected workflows with the behavior users expect from Word, Excel and PowerPoint. The checks run without launching Microsoft Office. They do not establish pixel equality or universal file compatibility.

## Large workbook editing

Open a second sheet with numbers 1 through 25,000 in column A and a sum over that range in B1. Warm up with one edit, then change A1 forty times. Read B1 and verify the total after every change. The benchmark measures time from entering the new value through leaving the cell and reading the dependent total. It includes browser automation overhead.

| Build | Growth in retained JS heap | Median edit | 95th percentile |
| --- | ---: | ---: | ---: |
| 0.144 baseline | 30.58 MiB | 190 ms | 268 ms |
| 0.145 | 1.34 MiB | 113 ms | 142 ms |
| 0.145 repeat | 1.34 MiB | 140 ms | 180 ms |

These are individual Linux Chromium runs on the same host. The heap readings follow two garbage collections at each endpoint and exclude native memory. Timings vary with system load. The roughly 96% reduction applies to growth during this sequence. It does not measure total app memory. The Windows test checks correctness without enforcing hardware-specific timings.

Build with `npm run build`. Set CHROME to the Chromium executable and run `node tests/benchmarkHistory.mjs`. Compare a baseline by running the same two test files against the built 0.144 application. Use `node tests/largeSheet.mjs` to exercise the full 40-step undo and redo chain, including absent cells, empty strings, zero, Boolean values and formulas. Ordinary edits retain just the changed cell and its sheet in history. Operations changing sheet structure, formatting or several cells still retain snapshots.

## Evidence and remaining limits

Each row names a test under `tests/`. The Windows workflow runs the packaged desktop scenarios. Run `node tests/compatibility.mjs` separately with the Python document libraries installed.

| Area | What to verify | Remaining limit |
| --- | --- | --- |
| 1. Writer layout | parityPages and sectionCounts check facing pages, section totals, restarts and mixed paper. | Fonts and floating objects can shift pagination. |
| 2. Sheets formulas | spillOrders and groupLevels check named arrays, dependent results, subtotals and XLSX reopen. | Relative spill names and some Excel functions remain unsupported. |
| 3. Large sheets | sheetHistory checks the active worksheet, undo, redo, branching and recalculated sums. | Direct edits still copy the live cell map. Bulk edits use snapshots. |
| 4. Slides | morphSlides and slidesRibbon check transitions, selection and formatting after PPTX round trips. | Complex masters and grouped elements may differ. |
| 5. Analysis | pivotReport and pivotDashboard check native summaries, cached values and refreshed GETPIVOTDATA. | External caches and advanced pivot layouts vary. |
| 6. VBA | macroNavigation and rankOrders check dictionaries, worksheet functions, sorting, removing duplicates and undo. | The interpreter supports a worksheet subset. General COM and desktop automation remain outside it. |
| 7. Queries and models | catalogReport, modelSnapshot and snapshotReport check relationships, imported measures, last recorded balances and refreshed reports. | Snapshot reports cannot author the native Power Pivot binary or run every DAX or M expression. |
| 8. Printing | parityPages checks PDF dimensions and blank leaves. sectionCounts checks recalculation after reflow. | Printer drivers and browser printing can differ from exported PDF. |
| 9. Ribbon | coverage39 and slidesRibbon exercise real commands and changed document content. | Some Office dialogs and shortcuts differ. |
| 10. Recovery | recovery and libraryBackup check interrupted saves, selective restores and rollback. | Backups are manual, unencrypted and limited to 128 MiB. |
| 11. Templates | templates checks independent copies across all editors. libraryBackup checks personal template transfers. | The bundled gallery is small. |
| 12. Slideshow and video | rehearsal checks timing. videoOutput decodes a one-second pan, verifies 30 frames and samples looped audio near both ends. | This clip cannot establish fidelity for every effect or long export. |
| 13. Proofing | proofing checks offline spelling, bulk corrections and undo in three editors. | Grammar and language coverage are limited. |
| 14. Distribution | previewPackage compares the installer and portable payloads. updates checks update handling. | Self-signing does not establish a publicly trusted publisher. |
| 15. Compatibility | compatibility and coverage39 check independent packages, original part preservation and exported results. | A larger collection of production files and direct visual comparisons would improve confidence. |

### Video export storage

Starting with 0.145.5, the desktop app writes JPEG frames into a temporary directory before encoding. Allow space on the system drive for those frames and the encoded MP4, plus space at the destination for the final file. Cancellation during rendering or encoding removes the temporary directory and preserves an existing destination. The videoOutput regression checks cleanup and cancellation before testing a complete export.
