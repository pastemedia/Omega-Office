# Omega Office 0.39 coverage

The four editors run locally. The optional command for opening an original in Microsoft Office is separate. Windows regression tests disable that command for the standalone scenarios. The list below describes the scope of this version. There is no independent 9/10 certification.

| Goal | New support | Remaining limits |
| --- | --- | --- |
| 1. Word layout | Subsequent A4 and Letter sections retain separate margins, orientation and paper on DOCX round trips. Print honors the four body margins and sheet size for page-starting sections. | Continuous layout changes, font metrics, floating objects and page numbering can still differ from Word. |
| 2. Excel formulas | DISC, INTRATE, PRICEDISC, RECEIVED and YIELDDISC use financial day-count bases 0–4. | No exhaustive Excel function coverage. |
| 3. Large workbooks | A direct cell edit can update the formula engine without scanning unrelated inputs. Bulk changes, undo and file loading use a full comparison. | The grid and history still allocate data. A 25,000-row correctness check does not establish a maximum workbook size or latency. |
| 4. Presentation editing | Select an object for six slide-edge and center alignment options or move it to the front or back. | Complex master inheritance, grouped shapes and exact PowerPoint fidelity remain incomplete. |
| 5. Analysis | Pivot calculations add product, row share and column share. Charts add 100% bars and columns with absolute-value normalization for signed values. | Floating charts and editable pivot settings require an Omega project. |
| 6. VBA | The standalone interpreter adds Left, Right, Mid, InStr, StrReverse, LTrim, RTrim, Int, Fix and Sgn in supported expressions. | No arbitrary native code, COM or complete VBA object model. InStr uses binary comparison. |
| 7. Queries and models | Fill up, Clean text and Word initials are repeatable steps. DAX adds ROUND, ROUNDUP, ROUNDDOWN, TRUNC, SIGN and QUOTIENT. | Imported Power Pivot tables and measures have limited support. No full M engine, DAX parity or native model authoring. |
| 8. Printing | The desktop PDF path requests tags and a document outline. Mixed paper sizes and margins work in Writer print layout. | Outline generation depends on heading semantics. No PDF accessibility certification. |
| 9. Ribbon | Select a heading row and data below, then use Formulas → Create from selection to name the columns. | Top-row names only. Use distinct ASCII headings. More Excel commands and dialogs remain. |
| 10. Recovery | Versions retains three earlier checkpoints alongside the latest checkpoint and named versions. Desktop saves stage files in the destination folder before replacement. | Checkpoints are local. Keep independent backups. |
| 11. Templates | Project brief, cash flow forecast with linked balances, and a four-slide quarterly review. | A small local gallery. |
| 12. Slideshow | Split, Circle, Diamond and Blinds, automatic advance in seconds and apply timing to all slides. PPTX carries these transitions, timing and three speed presets. | Use zero for manual advance. Timers start on slide entry. Click-triggered cues still require clicks. |
| 13. Proofing | Writer includes offline English, Spanish and French dictionaries. Reduced-motion preferences suppress slideshow transitions. | Spell checks show up to 16 words per pass. No full multilingual grammar engine. |
| 14. Distribution | Optional startup checks for stable releases and a Windows signing build path. | Release checks are off by default. Users install updates manually. Unsigned builds have no verified publisher. |
| 15. Compatibility testing | Tests include eight third-party Mammoth DOCX fixtures, mixed-section printing, exported PPTX timing, queries, pivot shares and XLSX formulas. | More independent production documents and visual baselines are needed. |

## Maintainer checks

Run npm ci and npm run build, then node tests/desk.mjs with CHROME set to a Chromium executable on Linux. Run node tests/largeSheet.mjs for the recalculation check. On Windows run npm run win and node tests/windows.mjs. The test harness fetches a pinned sample workbook for Power Pivot verification.

For an Authenticode build on Windows, install a trusted code-signing identity with its private key in the current user's personal certificate store. Set OMEGA_SIGN_THUMBPRINT to the certificate's Windows thumbprint and run npm run win:signed. The build signs the app after applying resources, signs the NSIS installer and checks signer and timestamp. It needs the timestamp service. Keep private keys out of the repository.

The release checker sends the version and a standard GitHub API request only when requested or opted in. It opens the project's official release page after a user click. It never runs downloaded files. Dictionary license information and package sources are in THIRD-PARTY.txt.
