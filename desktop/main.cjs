const { app, BrowserWindow, ipcMain, dialog, session } = require("electron");
const path = require("node:path"),
  fs = require("node:fs/promises"),
  { spawn } = require("node:child_process");
require("./updates.cjs");
let win, job;
const OPEN_EXT_RE = /\.(docx|docm|odt|rtf|epub|txt|xlsx|xlsm|ods|csv|pptx|pptm|omega|omegabackup)$/i;
function extractFileArg(argv) {
  for (const arg of (argv || []).slice(1)) {
    if (typeof arg !== "string" || arg.startsWith("-")) continue;
    if (OPEN_EXT_RE.test(arg)) return arg;
  }
  return null;
}
let pendingFile = extractFileArg(process.argv);
async function readLaunchFile(filePath) {
  if (!filePath || !OPEN_EXT_RE.test(filePath)) return null;
  try {
    const st = await fs.stat(filePath);
    if (!st.isFile() || st.size > 150 * 1024 * 1024) return null;
    const bytes = await fs.readFile(filePath);
    return { name: path.basename(filePath), bytes: new Uint8Array(bytes) };
  } catch {
    return null;
  }
}
const hasLock =
  typeof app.requestSingleInstanceLock === "function"
    ? app.requestSingleInstanceLock()
    : true;
if (!hasLock) {
  app.quit();
} else {
  app.on("second-instance", async (_, argv) => {
    const filePath = extractFileArg(argv);
    if (win && !win.isDestroyed()) {
      if (win.isMinimized()) win.restore();
      win.focus();
      if (filePath) {
        const payload = await readLaunchFile(filePath);
        if (payload && !win.isDestroyed())
          win.webContents.send("openExternalFile", payload);
      }
    }
  });
}
app.whenReady().then(() => {
  // Restrict recording to the primary editor. Each take requires native confirmation.
  const trusted = (w) =>
    win && !win.isDestroyed() && win.webContents === w && win.isFocused();
  session.defaultSession.setPermissionRequestHandler(
    async (w, permission, cb, details) => {
      if (!trusted(w) || !details.isMainFrame) return cb(false);
      if (permission === "local-fonts") return cb(true);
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
    if (job) {
      const previous = job;
      job = null;
      previous.proc.kill();
      await previous.done;
      await fs
        .rm(previous.dir, { recursive: true, force: true })
        .catch(() => {});
    }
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
    job?.proc.kill();
    presenter?.close();
  });
});
app.on("window-all-closed", () => app.quit());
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
function editorCommand(channel, run) {
  ipcMain.handle(channel, (event, ...args) => {
    if (!win || win.isDestroyed() || event.sender !== win.webContents ||
        event.senderFrame !== win.webContents.mainFrame)
      throw Error("Main window required");
    return run(event, ...args);
  });
}
const { listSystemFonts } = require("./systemFonts.cjs");
editorCommand("listSystemFonts", () => listSystemFonts());
editorCommand("takePendingFile", async () => {
  const filePath = pendingFile;
  pendingFile = null;
  return filePath ? readLaunchFile(filePath) : null;
});
editorCommand("printBytes", () =>
  win.webContents.printToPDF({
    printBackground: true,
    preferCSSPageSize: true,
    generateTaggedPDF: true,
    generateDocumentOutline: true,
  }),
);
editorCommand("save", async (_, name, data) => {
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
editorCommand(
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
      "pipe:0",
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
        // Loop decoded samples instead of seeking an input forever.
        // FFmpeg 6 on Windows can block at shutdown with -stream_loop.
        const samples = frameCount ? frameCount * 1600 : 2147483647;
        const repeat = track === "music"
          ? "aloop=loop=-1:size=" + Math.min(samples, 2147483647) + ","
          : "";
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
            ":a]aresample=48000," + repeat + "volume=" +
            level(vol) +
            ",adelay=" +
            delay +
            ":all=1,apad" + (frameCount ? "=whole_len=" + samples : "") + "[" +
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
    const proc = spawn(
      process.platform === "win32"
        ? app.isPackaged
          ? path.join(process.resourcesPath, "ffmpeg.exe")
          : path.join(__dirname, "../vendor/ffmpeg.exe")
        : "ffmpeg",
      args,
      { windowsHide: true, stdio: ["pipe", "ignore", "pipe"] },
    );
    let error = "";
    proc.stderr.on("data", (b) => (error = (error + b).slice(-800)));
    proc.stdin.on("error", () => {});
    const done = new Promise((resolve) => {
      proc.on("error", (e) => resolve(e.message));
      // The output file belongs to FFmpeg. Once it exits successfully we
      // can read the file without waiting for Windows pipe cleanup.
      proc.once("exit", (code) =>
        resolve(code === 0 ? "" : error || "Encoder stopped"),
      );
    });
    job = { dir, proc, done, dest, out };
    return true;
  },
);
editorCommand(
  "frame",
  (_, bytes) =>
    new Promise((resolve, reject) => {
      if (!job) return reject(Error("Export stopped"));
      job.proc.stdin.write(bytes, (e) => (e ? reject(e) : resolve(true)));
    }),
);
editorCommand("end", async (_, cancel) => {
  if (!job) return;
  const { dir, proc, done, dest, out } = job;
  try {
    if (cancel) proc.kill();
    else {
      // On Windows the child reads from a duplex named pipe. Ending just
      // the writable side can leave FFmpeg waiting for EOF on its reader.
      // Each frame has already completed its write before end is invoked.
      proc.stdin.end(() => proc.stdin.destroy());
    }
    const error = await done;
    if (cancel) return false;
    if (error) throw Error(error);
    await atomicSave(dest, null, out);
    return true;
  } finally {
    job = null;
    await fs.rm(dir, { recursive: true, force: true });
  }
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
