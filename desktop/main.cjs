const { app, BrowserWindow, ipcMain, dialog, session } = require("electron");
const path = require("node:path"),
  fs = require("node:fs/promises"),
  { spawn } = require("node:child_process");
require("./updates.cjs");
let win, job;
app.whenReady().then(() => {
  // Restrict recording to the primary editor. Each take requires native confirmation.
  const trusted = (w) =>
    win && !win.isDestroyed() && win.webContents === w && win.isFocused();
  session.defaultSession.setPermissionRequestHandler(
    async (w, permission, cb, details) => {
      if (!trusted(w) || !details.isMainFrame) return cb(false);
      if (permission === "display-capture") return cb(true); // handled by the display picker below
      if (
        permission !== "media" ||
        details.mediaTypes?.length !== 1 ||
        details.mediaTypes[0] !== "audio"
      )
        return cb(false);
      try {
        const { response } = await dialog.showMessageBox(win, {
          buttons: ["Cancel", "Record microphone"],
          defaultId: 0,
          cancelId: 0,
          message: "Record narration using your microphone?",
          detail:
            "Audio stays in this project. Recording stops after two minutes or when you stop it.",
        });
        cb(response === 1 && trusted(w));
      } catch {
        cb(false);
      }
    },
  );
  session.defaultSession.setDisplayMediaRequestHandler(async (request, cb) => {
    const active = () =>
      win && !win.isDestroyed() && request.frame === win.webContents.mainFrame;
    if (
      !active() ||
      !win.isFocused() ||
      !request.userGesture ||
      request.audioRequested ||
      !request.videoRequested
    )
      return cb({});
    try {
      const { screen, desktopCapturer } = require("electron");
      const display = screen.getDisplayMatching(win.getBounds());
      const { response } = await dialog.showMessageBox(win, {
        buttons: ["Cancel", "Record this display"],
        defaultId: 0,
        cancelId: 0,
        message: "Record everything visible on this display?",
        detail:
          "Other apps and notifications will be included. No sound is captured. Return to Omega Office to stop. Maximum two minutes.",
      });
      if (response !== 1 || !active()) return cb({});
      const sources = await desktopCapturer.getSources({
        types: ["screen"],
        thumbnailSize: { width: 0, height: 0 },
      });
      const video = sources.find((s) => s.display_id === String(display.id));
      cb(video && active() ? { video } : {});
    } catch {
      cb({});
    }
  });
  win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1000,
    minHeight: 680,
    autoHideMenuBar: true,
    backgroundColor: "#f7f8fb",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  win.webContents.on("will-prevent-unload", (event) => {
    const choice = dialog.showMessageBoxSync(win, {
      type: "warning",
      buttons: ["Keep editing", "Discard unsaved changes"],
      defaultId: 0,
      cancelId: 0,
      message: "Some projects have unsaved changes.",
      detail: "Wait for saving to finish, retry failed saves from Home, or export an Omega project before leaving.",
    });
    // Electron treats preventDefault here as permission to leave the page.
    if (choice === 1) event.preventDefault();
  });
  let lastCrash = 0;
  win.webContents.on("render-process-gone", () => reader?.close());
  win.webContents.on("render-process-gone", () => presenter?.close());
  win.webContents.on("render-process-gone", async (_, details) => {
    if (win.isDestroyed() || details.reason === "clean-exit") return;
    await abortExport();
    if (win.isDestroyed()) return;
    if (Date.now() - lastCrash < 30000) {
      dialog.showErrorBox(
        "Omega Office",
        "The editor stopped twice. Restart Omega Office to reopen saved projects.",
      );
      return app.quit();
    }
    lastCrash = Date.now();
    win.loadFile(path.join(__dirname, "../dist/index.html"));
  });
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.loadFile(path.join(__dirname, "../dist/index.html"));
  win.on("closed", () => {
    reader?.close();
    void abortExport();
    presenter?.close();
  });
});
app.on("window-all-closed", async () => {
  await abortExport();
  app.quit();
});
async function abortExport() {
  if (!job) return;
  const active = job;
  active.cancelled = true;
  active.proc?.kill();
  if (active.finishing) return active.finishing.catch(() => {});
  active.finishing = cleanExport(active);
  await active.finishing.catch(() => {});
}
async function cleanExport(active) {
  try {
    await active.file.close();
    await fs.rm(active.dir, { recursive: true, force: true, maxRetries: 3 });
  } finally {
    if (job === active) job = null;
  }
}
async function choose(name) {
  const ext = name.split(".").pop().toLowerCase();
  if (
    !/^(docx|docm|xlsm|odt|rtf|epub|ods|xlsx|pptx|pptm|pdf|txt|png|csv|omega|omegabackup|zip|mp4)$/.test(
      ext,
    )
  )
    throw Error("Invalid format");
  const { filePath } = await dialog.showSaveDialog(win, {
    defaultPath: name.replace(/[<>:"/\\|?*]/g, "_"),
    filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
  });
  if (filePath)
    return filePath.toLowerCase().endsWith("." + ext)
      ? filePath
      : filePath + "." + ext;
}
async function atomicSave(dest, bytes, source = null) {
  const temp = path.join(
    path.dirname(dest),
    ".omega-" + require("node:crypto").randomUUID() + ".tmp",
  );
  const file = await fs.open(temp, "wx");
  try {
    try {
      if (source) {
        const reader = await fs.open(source, "r");
        try {
          // Keep handle ownership explicit. A stream waiting to emit close
          // can otherwise hold up the final rename after encoding finishes.
          const buffer = Buffer.allocUnsafe(1024 * 1024);
          for (;;) {
            const { bytesRead } = await reader.read(buffer, 0, buffer.length);
            if (!bytesRead) break;
            await file.writeFile(buffer.subarray(0, bytesRead));
          }
        } finally {
          await reader.close();
        }
      } else await file.writeFile(bytes);
      await file.sync();
    } finally {
      await file.close();
    }
    await fs.rename(temp, dest);
  } catch (err) {
    await fs.unlink(temp).catch(() => {});
    throw err;
  }
}
ipcMain.handle("printBytes", () =>
  win.webContents.printToPDF({
    printBackground: true,
    preferCSSPageSize: true,
    generateTaggedPDF: true,
    generateDocumentOutline: true,
  }),
);
ipcMain.handle("save", async (_, name, data) => {
  const dest = await choose(name);
  if (dest)
    await atomicSave(
      dest,
      data ??
        (await win.webContents.printToPDF({
          printBackground: true,
          preferCSSPageSize: true,
          generateTaggedPDF: true,
          generateDocumentOutline: true,
        })),
    );
  return !!dest;
});
ipcMain.handle(
  "begin",
  async (
    _,
    name,
    audio,
    volume = 1,
    voice = null,
    gain = 1,
    offset = 0,
    clips = null,
    frameCount = null,
  ) => {
    if (job) throw Error("Export in progress");
    if (frameCount != null && (!Number.isSafeInteger(frameCount) || frameCount < 1))
      throw Error("Invalid video length");
    const dest = await choose(name + ".mp4");
    if (!dest) return false;
    const dir = await fs.mkdtemp(path.join(app.getPath("temp"), "omega-"));
    const args = [
      "-hide_banner",
      "-nostdin",
      "-loglevel",
      "error",
      "-f",
      "image2pipe",
      "-framerate",
      "30",
      "-vcodec",
      "mjpeg",
      "-i",
      path.join(dir, "frames.mjpeg"),
    ];
    // Keep a silent tail for short voice clips so video always controls duration.
    const filters = [],
      labels = [];
    const level = (n) => Math.min(1, Math.max(0, Number(n) || 0));
    try {
      for (const [track, bytes, vol] of [
        ["music", audio, volume],
        ["voice", voice, gain],
        ["clips", clips, 1],
      ]) {
        if (!bytes) continue;
        const file = path.join(dir, track);
        await fs.writeFile(file, bytes);
        if (track === "music") {
          args.push("-stream_loop", "-1");
          // Stop the demuxer itself, independently of the output muxer.
          if (frameCount) args.push("-t", String(frameCount / 30));
        }
        args.push(
          "-protocol_whitelist",
          "file",
          "-f",
          bytes[0] === 82
            ? "wav"
            : bytes[0] === 0x1a &&
                bytes[1] === 0x45 &&
                bytes[2] === 0xdf &&
                bytes[3] === 0xa3
              ? "matroska"
              : "mp3",
          "-i",
          file,
        );
        const delay =
          track === "voice"
            ? Math.round(
                Math.min(86400, Math.max(0, Number(offset) || 0)) * 1000,
              )
            : 0;
        filters.push(
          "[" +
            (labels.length + 1) +
            ":a]aresample=48000,volume=" +
            level(vol) +
            ",adelay=" +
            delay +
            ":all=1,apad[" +
            track +
            "]",
        );
        labels.push("[" + track + "]");
      }
      if (labels.length) {
        filters.push(
          labels.join("") +
            "amix=inputs=" +
            labels.length +
            ":normalize=0" +
            // Bound looping music and padded narration to the same number
            // of 48 kHz samples as the 30 fps timeline.
            (frameCount ? ",atrim=end_sample=" + frameCount * 1600 : "") +
            "[mixed]",
        );
        args.push(
          "-filter_complex",
          filters.join(";"),
          "-map",
          "0:v",
          "-map",
          "[mixed]",
          ...(frameCount ? ["-t", String(frameCount / 30)] : ["-shortest"]),
          "-c:a",
          "aac",
        );
      }
    } catch (err) {
      await fs.rm(dir, { recursive: true, force: true });
      throw err;
    }
    const out = path.join(dir, "out.mp4");
    args.push(
      "-pix_fmt",
      "yuv420p",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-movflags",
      "+faststart",
      out,
    );
    // A regular input has a definite end even on Windows builds where
    // FFmpeg can wait indefinitely for a redirected stdin handle.
    try {
      const file = await fs.open(path.join(dir, "frames.mjpeg"), "wx");
      job = { file, dir, dest, out, args, frameCount, written: 0 };
    } catch (err) {
      await fs.rm(dir, { recursive: true, force: true });
      throw err;
    }
    return true;
  },
);
ipcMain.handle("frame", async (_, bytes) => {
  const active = job;
  if (!active || active.finishing) throw Error("Export stopped");
  await active.file.writeFile(bytes);
  active.written++;
  return true;
});
async function finishExport(active) {
  const { file, dest, out, args, frameCount, written } = active;
  try {
    await file.close();
    if (active.cancelled) return false;
    if (!written || (frameCount && written !== frameCount))
      throw Error("Incomplete video frames");
    const encoder = process.platform === "win32"
      ? app.isPackaged
        ? path.join(process.resourcesPath, "ffmpeg.exe")
        : path.join(__dirname, "../vendor/ffmpeg.exe")
      : "ffmpeg";
    const proc = spawn(encoder, args, {
      windowsHide: true, stdio: ["ignore", "ignore", "pipe"],
    });
    active.proc = proc;
    let error = "";
    proc.stderr.on("data", (b) => (error = (error + b).slice(-800)));
    const code = await new Promise((resolve, reject) => {
      proc.once("error", reject);
      proc.once("close", resolve);
    });
    if (active.cancelled) return false;
    if (code !== 0) throw Error(error || "Encoder stopped");
    await atomicSave(dest, null, out);
    return true;
  } finally {
    await cleanExport(active);
  }
}
ipcMain.handle("end", async (_, cancel) => {
  if (!job) return false;
  if (cancel) {
    await abortExport();
    return false;
  }
  return (job.finishing ??= finishExport(job));
});
let presenter;
ipcMain.handle("presenter", async (e, state) => {
  if (e.sender !== win.webContents) return;
  if (!state) {
    presenter?.close();
    return;
  }
  if (!presenter) {
    const screen = require("electron").screen;
    const display = screen.getDisplayMatching(win.getBounds());
    const { x, y } = (
      screen.getAllDisplays().find((d) => d.id !== display.id) || display
    ).workArea;
    const view = (presenter = new BrowserWindow({
      x: x + 30,
      y: y + 30,
      width: 800,
      height: 640,
      autoHideMenuBar: true,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        preload: path.join(__dirname, "notes.cjs"),
      },
    }));
    view.webContents.on("will-navigate", (e) => e.preventDefault());
    view.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    view.on("closed", () => {
      presenter = null;
      if (!win.isDestroyed()) win.webContents.send("advance", "Escape");
    });
    await view.loadFile(path.join(__dirname, "../dist/index.html"), {
      query: { presenter: "1" },
    });
  }
  presenter?.webContents.send("notes", state);
});
ipcMain.on("advance", (e, key) => {
  if (e.sender === presenter?.webContents && !win.isDestroyed())
    win.webContents.send("advance", key);
});
app.on("before-quit", () => presenter?.close());

ipcMain.handle("officeOriginal", async (event) => {
  if (
    !win ||
    event.sender !== win.webContents ||
    event.senderFrame !== win.webContents.mainFrame
  )
    throw Error("Main window required");
  return require("./office.cjs").openOriginal(win, dialog);
});
ipcMain.handle("importModel", async (event) => {
  if (
    !win ||
    event.sender !== win.webContents ||
    event.senderFrame !== win.webContents.mainFrame
  )
    throw Error("Main window required");
  return require("./model-reader.cjs").importModel(win, dialog);
});

ipcMain.handle("pressPDF", async (event, bytes, mode) => {
  if (
    event.sender !== win.webContents ||
    event.senderFrame !== win.webContents.mainFrame
  )
    throw Error("Main window required");
  return require("./press.cjs").convert(bytes, mode);
});

let reader;
function writerCaller(event) {
  if (
    win.isDestroyed() ||
    event.sender !== win.webContents ||
    event.senderFrame !== win.webContents.mainFrame
  )
    throw Error("Main window required");
}
ipcMain.handle("writerPaste", (event) => {
  writerCaller(event);
  if (win.isFocused()) win.webContents.paste();
});
ipcMain.handle("writerCapture", async (event) => {
  writerCaller(event);
  const { response } = await dialog.showMessageBox(win, {
    type: "question",
    buttons: ["Cancel", "Capture screen"],
    cancelId: 0,
    defaultId: 0,
    message: "Insert a screenshot of this display?",
    detail:
      "Omega Office will hide briefly. Everything visible underneath on this display will be included in your document.",
  });
  if (response !== 1 || win.isDestroyed()) return;
  const { screen, desktopCapturer } = require("electron");
  const display = screen.getDisplayMatching(win.getBounds());
  win.hide();
  try {
    await new Promise((done) => setTimeout(done, 450));
    const sources = await desktopCapturer.getSources({
      types: ["screen"],
      thumbnailSize: { width: 2560, height: 2560 },
    });
    const source =
      sources.find((s) => s.display_id === String(display.id)) ||
      (sources.length === 1 && sources[0]);
    if (!source || source.thumbnail.isEmpty())
      throw Error("Capture unavailable");
    return source.thumbnail.toDataURL();
  } finally {
    if (!win.isDestroyed()) win.show();
  }
});
ipcMain.handle("writerView", async (event, action, state) => {
  writerCaller(event);
  if (action === "close") return reader?.close();
  if (action === "arrange" && reader) {
    const { x, y, width, height } =
      require("electron").screen.getDisplayMatching(win.getBounds()).workArea;
    if (width < 1460) return false;
    for (const w of [win, reader]) if (w.isMaximized()) w.unmaximize();
    const left = Math.max(1000, Math.floor(width / 2));
    win.setBounds({ x, y, width: left, height });
    reader.setBounds({ x: x + left, y, width: width - left, height });
    reader.show();
    return true;
  }
  if (action === "open" && !reader) {
    const view = (reader = new BrowserWindow({
      width: 810,
      height: 810,
      minWidth: 420,
      autoHideMenuBar: true,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        preload: path.join(__dirname, "reader.cjs"),
      },
    }));
    view.webContents.on("will-navigate", (e) => e.preventDefault());
    view.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    view.on("closed", () => {
      reader = null;
      if (!win.isDestroyed()) win.webContents.send("readerClosed");
    });
    await view.loadFile(path.join(__dirname, "../dist/index.html"), {
      query: { reader: "1" },
    });
  }
  if (action === "open") reader?.show();
  if (state) reader?.webContents.send("readerData", state);
});
