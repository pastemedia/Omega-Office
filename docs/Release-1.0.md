# Omega Office 1.0.0 release review

This review covers the repository through automated checks and targeted inspection. It does not certify every line, bundled binary or third-party library.

| Area | Review and verification |
| --- | --- |
| All four editors | TypeScript and Vite production build, Chromium scenarios, packaged Windows tests with the Microsoft Office launch command disabled |
| Writer and file exchange | Review of HTML sanitization and rendering paths, document recovery, DOCX preservation, section pagination and PDF checks |
| Sheets | Formula and workbook round trips, 25,000-row edit history, chart gallery and model import tests |
| Slides and Video | PPTX round trips, transitions, rehearsal, export cancellation and decoded MP4 motion and audio |
| Desktop | Electron sandbox, isolated preload, file saves, subprocess limits, update verification and packaging |
| Distribution | Lockfile audit including development dependencies, signed executable, installer and portable payload comparison, SHA-256 manifests |

## Changes and measurements

- The lockfile audit reported nine high and six moderate dependency findings including transitive reports. Pinned overrides brought the report to zero at review time. Recheck them with npm audit and retest packaging before changing them. These counts include build tools. They are not a count of exploitable defects in the app.
- The on-demand Sheets chart module went from 1,135,030 to 693,565 minified bytes in the Linux build. Sheets registers the required series and components, keeps its canvas and resize observer while editing, and replaces old chart options. The gallery regression checks that all 25 choices repaint using one instance. The measurement concerns the chart module alone.
- Desktop save, print and MP4 commands now require the main editor frame. The Chromium harness tests rejection of unrelated windows and child frames. The Writer test selects the column count control separately from the column divider checkbox.

## Boundaries

Keep original Office documents. Layout, macros, embedded objects, formulas, imported data models and slide masters can change during editing. See [the 15-area review](Progress-0.145.md). The optional external Office command is separate from the standalone editors. The self-signed Windows build has no publicly verified publisher. Packaging tests extract the installer and exercise its contents. They do not click through a clean-machine installation or test every printer, Windows configuration or codec.

Use the release checksums and the exact release tag when reproducing the build. See the README for build steps, dependencies and licenses.
