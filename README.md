# Omega Office 1.2.3

Omega Office brings **documents, spreadsheets, presentations, and slideshow videos** together in one fast, offline desktop app. No Microsoft Office installation or cloud account is required.

**[Download Windows Installer (1.0.0)](https://github.com/pastemedia/Omega-Office/releases/download/v1.0.0/OmegaOffice-Setup-x64.exe)** · [Changelog](CHANGELOG.md) · [Build & Test](#build-and-test) · [License](LICENSE)

![Omega Office home with Writer, Sheets, Slides and Video](docs/home.png)

## Suite Overview

| Tool | What you can do |
| --- | --- |
| **Writer** | Edit DOCX, track changes, facing-page book PDF layout, footnotes, mail merge, and offline spelling (EN/FR/ES). |
| **Sheets** | Work with XLSX, dynamic arrays, charts, pivot summaries, DAX subset reports, Power Pivot snapshot import, VBA worksheet macro previews, and 25,000+ row compact undo history. |
| **Slides** | Create presentations, open and save PPTX, transitions, speaker notes, slide masters, and offline presenter view. |
| **Video** | Turn photos, slides, and clips into MP4 videos with Ken Burns motion, chroma key, keyframes, narration, music, and FFmpeg export. |

## Pictures & Direct Manipulation

- **Drop anywhere**: Drag PNG, JPEG, or WebP files (up to 12 MB) into any open editor—or press **Ctrl+Alt+I**—with a live drop-zone banner.
- **Drag to move**: Move pictures between paragraphs in **Writer** (with a live insertion line), between cells in **Sheets** (with a target cell highlight), or freely on **Slides**.
- **Proportional resize**: Drag the blue corner handle (shows a live pixel & percentage badge) or focus the handle and use arrow keys.
- **Picture Format** (**Ctrl+Alt+F** or double-click a picture):
  - **8-handle crop** box with rule-of-thirds guides and **aspect ratio presets** (`Free`, `1:1`, `4:3`, `16:9`, `3:2`, `4:5`, `2:3`).
  - **One-click color presets** (`Original`, `Vivid`, `Warm`, `Cool`, `B&W`, `Contrast`, `Vintage`, `Fade`) plus Brightness, Contrast, Saturation, Hue, Grayscale, Sepia, Blur, and Opacity sliders.
  - **Transform tools**: Rotate left/right (`R` / `Shift+R`), Flip H/V (`H` / `V`), and fine Straighten (-45° to +45°).
  - **Live canvas preview** with output pixel dimensions, in-dialog **Undo / Redo** (`Ctrl+Z` / `Ctrl+Y`), and `Enter` to apply.

## Keyboard Shortcuts

Press **F1** (or click the keyboard icon beside the project name) to view shortcuts specific to the active editor:

| Shortcut | Action |
| --- | --- |
| `Ctrl+N` / `Ctrl+O` | New project / Open file |
| `Ctrl+S` / `Ctrl+Shift+S` | Save Omega project / Export options |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo |
| `Ctrl+Alt+I` | Insert pictures |
| `Ctrl+Alt+F` | Format selected picture |
| `Ctrl+P` | Print (Writer, Sheets, Slides) |
| `F1` | Contextual keyboard shortcuts |

## Windows 10 and 11

- **Portable**: Extract the complete ZIP and run `Omega Office.exe`.
- **Installer**: Run `OmegaOffice-Setup-x64.exe` for a per-user installation.
- **Verification**: Compare SHA-256 digests against the release manifest before installing. The v1 installer is self-signed; Windows may show an unknown publisher warning. Leave Windows protections enabled. The built-in update verifier requires a trusted publisher and rejects self-signed installers.

See [Release 1.0 review](docs/Release-1.0.md) and [Suite comparison](docs/Comparison.md) for interoperability details and boundaries.

## Security & Privacy

- 100% offline-first: documents, spreadsheets, slides, and videos stay on your machine.
- Hardened Electron shell: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, frame-locked IPC commands, denied navigation/popups, and native confirmation dialogs for microphone or display capture.
- Atomic file writes (`fsync` + `rename`) and DOM sanitization via DOMPurify.

## Build and Test

```bash
npm ci
npm run build        # TypeScript check + Vite production bundle
npm start            # Launch Electron desktop app
```

### Verification

- Type-check only: `npx tsc --noEmit`
- End-to-end Playwright suite (requires Chromium & FFmpeg): `npm test`
- Windows installer build: `npm run win` (or `npm run win:selfsigned` / `npm run win:signed` with `OMEGA_SIGN_THUMBPRINT`)

## Documentation & History

- **[CHANGELOG.md](CHANGELOG.md)** — Full version-by-version release notes (1.2.3 back to early previews).
- **[docs/Release-1.0.md](docs/Release-1.0.md)** — Security, bundle size, and release verification notes.
- **[docs/Comparison.md](docs/Comparison.md)** — Feature comparison against Microsoft 365, LibreOffice, and Google Workspace.
- **[docs/Progress-0.145.md](docs/Progress-0.145.md)** — 15-area review and 25,000-row Sheets benchmark.
- **[THIRD-PARTY.txt](THIRD-PARTY.txt)** — Third-party dependency notices.

## License

Licensed under the [GPL-3.0-or-later](LICENSE).
