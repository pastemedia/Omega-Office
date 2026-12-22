import { preview } from "vite";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
const require = createRequire(import.meta.url),
  dir = fs.mkdtempSync(path.join(tmpdir(), "omega-tests-"));
const handlers = {};
const sender = { mainFrame: {}, on() {}, setWindowOpenHandler() {} };
const mainEvent = { sender, senderFrame: sender.mainFrame };
require.cache[require.resolve("electron")] = {
  exports: {
    BrowserWindow: class { webContents = sender; isDestroyed() {return false} loadFile() {} on() {} },
    shell: null,
    session: { defaultSession: { setPermissionRequestHandler() {}, setDisplayMediaRequestHandler() {} } },
    app: { on() {}, getPath: () => dir, whenReady: () => ({ then(fn) {fn()} }) },
    ipcMain: { on() {}, handle: (k, v) => (handlers[k] = v) },
    dialog: {
      showSaveDialog: (_, args) => ({
        filePath: path.join(dir, args.defaultPath),
      }),
    },
  },
};
require("../desktop/main.cjs");
for (const channel of ["save", "printBytes", "begin", "frame", "end"]) {
  assert.throws(() => handlers[channel]({ sender, senderFrame: {} }), /Main window required/);
  assert.throws(() => handlers[channel]({ ...mainEvent, sender: {} }), /Main window required/);
}
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: [],
});
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
p.setDefaultTimeout(6500);
let errors = [];
p.on("pageerror", (e) => {
  errors.push(e);
  console.log(e);
});
p.on("console", (msg) => {
  if (msg.type() === "error") console.log(msg.text().slice(0, 300));
});
const click = (t) => p.getByText(t, { exact: true }).first().click();
const shot = async (k) => {
  await p.waitForTimeout(250);
  await p.screenshot({ path: path.join(dir, k + ".png") });
};
async function round(ext) {
  await click("Export");
  const dl = p.waitForEvent("download");
  await click(ext.toUpperCase());
  const f = await dl;
  const dest = path.join(dir, f.suggestedFilename());
  await f.saveAs(dest);
  console.log(ext, fs.statSync(dest).size);
  await p.locator("main>input").setInputFiles(dest);
  await p.waitForFunction(
    (n) => document.querySelectorAll(".tabs>div").length === n,
    { docx: 2, xlsx: 4, pptx: 6 }[ext],
  );
}
try {
  console.log(dir);
  const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  server.httpServer.unref();
  await p.goto(server.resolvedUrls.local[0]);
  await p.getByText("Project Budget", { exact: true }).first().waitFor();
  await shot("Home");
  await click("Settings");
  await click("dark");
  await click("Done");
  await shot("Dark");
  await click("Settings");
  await click("light");
  await click("Done");
  await click("Field Notes");
  await p.locator(".page").press("End");
  await p.keyboard.type("Hello");
  await p.getByTitle("Insert table").click();
  await p.getByLabel("Paper").selectOption("Letter");
  await p.getByLabel("Page numbers").check();
  await p.getByRole("combobox", { name: "Columns", exact: true }).selectOption("2");
  await p.getByLabel("Header").fill("Studio journal");
  await p.getByLabel("Footer").fill("Confidential");
  await p.locator(".page").press("Control+End");
  await p.keyboard.type(" Text for testing. ");
  await p.keyboard.insertText("বাংলা  ꯃꯤꯇꯩ  हिन्दी");
  await click("Review");
  await click("Track changes");
  await p.locator(".page").press("Control+End");
  await p.keyboard.type(" mispelled");
  await p.locator(".revision ins").first().waitFor();
  await click("Check English spelling");
  await p
    .getByText("mispelled", { exact: true })
    .last()
    .waitFor({ timeout: 18000 });
  await click("Reject all");
  await p.locator(".page").press("Control+End");
  await p.getByPlaceholder("Footnote or source").fill("Research notes");
  await click("Insert footnote");
  await p.getByLabel("Auto contents").check();
  await click("Review");
  await shot("Writer");
  await click("Book layout");
  await p.waitForFunction(
    () => !document.querySelector(".book .primary").disabled,
  );
  await shot("Book");
  await p.exposeFunction("testPrint", async () =>
    Array.from(await p.pdf({ preferCSSPageSize: true, printBackground: true })),
  );
  await p.exposeFunction("testSave", (bytes) =>
    fs.writeFileSync(path.join(dir, "book.pdf"), Buffer.from(bytes)),
  );
  await p.evaluate(() => {
    window.office = {
      printBytes: async () => new Uint8Array(await window.testPrint()),
      save: (n, b) => window.testSave(Array.from(b)),
    };
  });
  await click("Export book PDF");
  for (let i = 0; i < 80 && !fs.existsSync(path.join(dir, "book.pdf")); i++)
    await p.waitForTimeout(200);
  assert.ok(fs.existsSync(path.join(dir, "book.pdf")));
  await p.evaluate(() => delete window.office);
  await click("← Editor");
  await p.pdf({ path: path.join(dir, "Writer.pdf"), preferCSSPageSize: true });
  await round("docx");
  assert.match(await p.locator(".page").innerText(), /Hello/);
  assert.equal(await p.locator(".page table").count(), 1);
  assert.equal(
    await p.locator(".page sup[data-note]").getAttribute("data-note"),
    "Research notes",
  );
  assert.equal(await p.getByLabel("Paper").inputValue(), "Letter");
  assert.equal(await p.getByRole("combobox", { name: "Columns", exact: true }).inputValue(), "2");
  assert.equal(await p.getByLabel("Header").inputValue(), "Studio journal");
  await p.getByTitle("Home").click();
  await click("Project Budget");
  await p.getByLabel("D2", { exact: true }).focus();
  await p.getByLabel("Insert formula").selectOption("SUMIF");
  await p.getByLabel("A1", { exact: true }).focus();
  assert.equal(await p.getByLabel("D2", { exact: true }).inputValue(), "3200");
  await click("Pivot table");
  await p.getByLabel("Last row").fill("6");
  await click("Create pivot");
  assert.equal(await p.getByLabel("B2", { exact: true }).inputValue(), "3200");
  await click("Refresh pivot");
  await click("Budget");
  await p.getByLabel("Compare").selectOption("2");
  await p.getByLabel("B2", { exact: true }).focus();
  await p.getByLabel("Number format").selectOption("#,##0.00");
  await p.getByLabel("A1", { exact: true }).focus();
  await p.getByLabel("C2", { exact: true }).focus();
  await click("Rules");
  await p.getByLabel("Validation").selectOption("Number");
  await p.getByLabel("Maximum").fill("20000");
  await p.getByLabel("Highlight").selectOption("Above");
  await p.getByLabel("Threshold").fill("2300");
  await click("Apply rules");
  await p.getByLabel("C2", { exact: true }).fill("90000");
  await p.getByLabel("A2", { exact: true }).focus();
  assert.equal(await p.getByLabel("C2", { exact: true }).inputValue(), "2700");
  await p.locator(".toast").click();
  await click("Dashboard");
  assert.equal(
    await p.locator(".metrics h2").first().textContent(),
    (14400).toLocaleString(),
  );
  await p.getByLabel("Exclude Total", { exact: false }).uncheck();
  assert.equal(
    await p.locator(".metrics h2").first().textContent(),
    (28800).toLocaleString(),
  );
  await p.getByLabel("Exclude Total", { exact: false }).check();
  await shot("Dashboard");
  await click("Done");
  await shot("Sheets");
  async function jump(cell) {
    const a = p.getByLabel("Go to cell");
    await a.fill(cell);
    await a.press("Enter");
    await p.getByLabel(cell, { exact: true }).waitFor();
  }
  await jump("XFD1048576");
  await p.getByLabel("XFD1048576", { exact: true }).fill("42");
  await jump("A1");
  await p.getByLabel("E2", { exact: true }).fill("=XFD1048576*2");
  await p.getByLabel("A1", { exact: true }).focus();
  assert.equal(await p.getByLabel("E2", { exact: true }).inputValue(), "84");
  assert.ok((await p.locator(".gridwrap tbody tr").count()) < 120);
  await jump("XFD1048576");
  await shot("LastRow");
  await jump("A1");
  assert.equal(await p.getByLabel("B7", { exact: true }).inputValue(), "14400");
  await round("xlsx");
  assert.equal(await p.getByLabel("E2", { exact: true }).inputValue(), "84");
  assert.equal(
    await p.getByLabel("B2", { exact: true }).inputValue(),
    "3,200.00",
  );
  assert.equal(await p.getByLabel("B7", { exact: true }).inputValue(), "14400");
  await p.getByTitle("Home").click();
  await click("Studio Portfolio");
  await p.getByLabel("Transition", { exact: true }).selectOption("Diamond");
  await p.getByLabel("Advance after seconds").fill("15");
  await p.getByLabel("Transition seconds").fill("1.5");
  await p.locator(".slides .item").first().click();
  await p.getByLabel("Entrance", { exact: true }).selectOption("Rise");
  await p.getByLabel("Speaker notes").fill("Present the portfolio");
  await shot("Presentation");
  const movie = path.join(dir, "embed.mp4");
  execFileSync("ffmpeg", [
    "-loglevel",
    "error",
    "-f",
    "lavfi",
    "-i",
    "testsrc2=size=320x180:rate=30",
    "-t",
    "0.5",
    "-c:v",
    "libx264",
    movie,
  ]);
  await p.locator('input[accept=".mp4"]').setInputFiles(movie);
  await p.locator(".slides .item.marked img").waitFor();
  fs.unlinkSync(movie);
  await click("Slide master");
  await p.getByLabel("Deck footer").fill("Studio 2026");
  await p.getByLabel("Slide numbers").check();
  await shot("Slides");
  await click("Present");
  await p.locator('.present [data-enter="Rise"]').waitFor();
  await p.keyboard.press("Escape");
  if (await p.locator(".present").count())
    await p.locator(".present button").click();
  await p.pdf({
    path: path.join(dir, "Slides.pdf"),
    preferCSSPageSize: true,
    printBackground: true,
  });
  await round("pptx");
  assert.match(await p.locator(".slides").innerText(), /Selected/);
  assert.equal(
    await p.getByLabel("Transition", { exact: true }).inputValue(),
    "Diamond",
  );
  assert.equal(await p.getByLabel("Advance after seconds").inputValue(), "15");
  assert.equal(await p.getByLabel("Transition seconds").inputValue(), "1.5");
  assert.match(
    await p.getByLabel("Speaker notes").inputValue(),
    /Present the portfolio/,
  );
  await click("Present");
  await p.locator(".present video").waitFor();
  await p.keyboard.press("Escape");
  await click("Create Video");
  await click("Edit frames");
  await shot("Video");
  await click("Done");
  await p.getByLabel("Motion", { exact: true }).selectOption("Zoom in");
  await p.getByLabel("Transition", { exact: true }).selectOption("Iris");
  const grip = await p.locator(".timeline .right").first().boundingBox();
  const duration = await p.getByLabel("Seconds", { exact: true }).inputValue();
  await p.mouse.move(grip.x + 4, grip.y + 12);
  await p.mouse.down();
  await p.mouse.move(grip.x - 45, grip.y + 12, { steps: 8 });
  await p.mouse.up();
  assert.notEqual(
    await p.getByLabel("Seconds", { exact: true }).inputValue(),
    duration,
  );
  await p.getByLabel("Seconds", { exact: true }).fill("1");
  await p.getByTitle("Later").click();
  await p.locator(".timeline button").first().click();
  await p.getByLabel("Motion", { exact: true }).selectOption("Pan left");
  await p.getByLabel("Seconds", { exact: true }).fill("1");
  await p.exposeFunction("send", async (k, ...args) => {
    if (k === "frame") args[0] = Buffer.from(args[0], "base64");
    if (k === "begin" && args[1]) args[1] = Buffer.from(args[1], "base64");
    if (k === "begin" && args[3]) args[3] = Buffer.from(args[3], "base64");
    if (k === "begin" && args[6]) args[6] = Buffer.from(args[6], "base64");
    return handlers[k](mainEvent, ...args);
  });
  await p.evaluate(() => {
    const b64 = (a) => {
      let s = "";
      for (const v of a) s += String.fromCharCode(v);
      return btoa(s);
    };
    window.office = {
      begin: (n, a, v, b, g, o, mix, frameCount) =>
        window.send(
          "begin",
          n,
          a && b64(a),
          v,
          b && b64(b),
          g,
          o,
          mix && b64(mix),
          frameCount,
        ),
      frame: (a) => window.send("frame", b64(a)),
      end: (c) => window.send("end", c),
    };
  });
  const clip = path.join(dir, "clip.webm");
  execFileSync("ffmpeg", [
    "-loglevel",
    "error",
    "-f",
    "lavfi",
    "-i",
    "testsrc2=size=320x180:rate=30",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=220",
    "-t",
    "1.5",
    "-c:v",
    "libvpx",
    "-c:a",
    "libopus",
    clip,
  ]);
  await p.locator('.tools input[accept*="pptx"]').setInputFiles(clip);
  await p.getByLabel("Trim out (s)").fill("1");
  await p.locator(".movie input[type=range]").evaluate((el) => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    ).set.call(el, "2.5");
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await click("Split at playhead");
  await p.locator(".timeline button").nth(3).waitFor();
  await p.locator(".timeline button").first().click();
  await p.locator('input[accept=".mp4,.webm"]').setInputFiles(clip);
  await p.getByLabel("Overlay clip").waitFor();
  await p.getByLabel("Green screen").check();
  await click("Colour & keyframes");
  await p.locator(".effects input").first().fill("105");
  await p.locator(".movie input[type=range]").first().fill("0.5");
  await click("Add keyframe");
  await p.locator(".effects input").last().fill("1.7");
  await shot("Effects");
  await click("Colour & keyframes");
  await shot("Overlay");
  const wav = path.join(dir, "test.wav");
  execFileSync("ffmpeg", [
    "-loglevel",
    "error",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=440:duration=2",
    wav,
  ]);
  await p.locator('input[accept=".wav,.mp3"]').first().setInputFiles(wav);
  await p.getByTitle("Remove music").waitFor();
  await p.locator('input[accept=".wav,.mp3"]').last().setInputFiles(wav);
  await p.getByTitle("Remove narration").waitFor();
  await p.locator(".voice input[type=number]").fill("0.4");
  await click("+ Title");
  await p.getByLabel("Overlay text").fill("Studio");
  await p.locator(".tools select").last().selectOption("2160");
  await shot("Tracks");
  await click("Export MP4");
  await p.getByText("MP4 saved").waitFor({ timeout: 130000 });
  const file = path.join(
    dir,
    fs.readdirSync(dir).find((n) => n.endsWith(".mp4")),
  );
  const info = JSON.parse(
    execFileSync("ffprobe", [
      "-loglevel",
      "error",
      "-show_streams",
      "-of",
      "json",
      file,
    ]),
  );
  assert.equal(info.streams[0].nb_frames, "90");
  assert.equal(info.streams[1].codec_name, "aac");
  assert.equal(info.streams[0].width, 3840);
  assert.equal(info.streams[0].height, 2160);

  await p.reload();
  await p
    .getByText("Studio Portfolio Movie", { exact: true })
    .first()
    .waitFor();
  await p.locator(".launch button").first().click();
  await p.getByLabel("Header").fill("Saved after refresh");
  await p.getByText("Saved locally", { exact: true }).waitFor();
  await p.reload();
  await click("Untitled Document");
  assert.equal(
    await p.getByLabel("Header").inputValue(),
    "Saved after refresh",
  );
  await click("Recover");
  await p.waitForFunction(() =>
    document
      .querySelector('[aria-label="Project name"]')
      .value.endsWith(" recovered"),
  );
  assert.equal(await p.getByLabel("Header").inputValue(), "");
  await p.getByTitle("Home").click();
  if (process.env.DEMO) {
    await click("Golden Hour");
    await p.evaluate(() => {
      window.office = {
        begin: (n) => window.send("begin", n, null),
        frame: (a) => {
          let s = "";
          for (const v of a) s += String.fromCharCode(v);
          return window.send("frame", btoa(s));
        },
        end: (c) => window.send("end", c),
      };
    });
    await p.locator(".tools select").last().selectOption("720");
    await shot("Timeline");
    await click("Export MP4");
    await p.getByText("MP4 saved").waitFor({ timeout: 150000 });
  }
  assert.deepEqual(errors, []);
  console.log("Passed");
} catch (e) {
  await shot("Failure");
  console.log((await p.locator("body").innerText()).slice(-450));
  throw e;
} finally {
  await browser.close();
}
