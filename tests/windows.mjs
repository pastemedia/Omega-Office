import "./office-launch.mjs";
import { scenarios } from "./scenarios.mjs";
// Launch the packaged app using a temporary Windows user data directory.
import { _electron as electron } from "playwright-core";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
if (process.platform !== "win32") throw Error("Run on a Windows x64 machine");
const profile = mkdtempSync(path.join(tmpdir(), "omega-test-"));
const executablePath = path.resolve("release/win-unpacked/Omega Office.exe");
const run = async (task) => {
  const app = await electron.launch({
    executablePath,
    args: ["--user-data-dir=" + profile],
  });
  try {
    const p = await app.firstWindow();
    await p.getByText("Home", { exact: true }).first().waitFor();
    const actual = await app.evaluate(({ app }) => app.getPath("userData"));
    assert.equal(path.resolve(actual).toLowerCase(), profile.toLowerCase());
    await task(p, app);
  } finally {
    await app.close();
  }
};
await run(async (p, app) => {
  await p.getByText("Field Notes", { exact: true }).first().click();
  await p.getByLabel("Header").fill("Windows persistence test");
  await p.getByText("Saved locally", { exact: true }).waitFor();
  // The old Playwright page target is invalid after a forced crash.
  await app.evaluate(
    ({ BrowserWindow }) =>
      new Promise((resolve, reject) => {
        const wc = BrowserWindow.getAllWindows()[0].webContents;
        const timer = setTimeout(
          () => reject(new Error("Recovery timed out")),
          20000,
        );
        wc.once("did-finish-load", async () => {
          clearTimeout(timer);
          try {
            await wc.executeJavaScript(`new Promise((ok, fail) => {
          const end = Date.now() + 15000;
          const check = () => {
            if (document.body.innerText.includes("Field Notes")) return ok(true);
            if (Date.now() > end) return fail(new Error("Missing recovered project"));
            setTimeout(check, 150);
          };
          check();
        })`);
            resolve(true);
          } catch (error) {
            reject(error);
          }
        });
        wc.forcefullyCrashRenderer();
      }),
  );
});
await run(async (p) => {
  await p.getByText("Field Notes", { exact: true }).first().click();
  assert.equal(
    await p.getByLabel("Header").inputValue(),
    "Windows persistence test",
  );
  await p.getByText("Recover", { exact: true }).click();
  await p.waitForFunction(() =>
    document
      .querySelector('[aria-label="Project name"]')
      .value.endsWith(" recovered"),
  );
  assert.equal(await p.getByLabel("Header").inputValue(), "");
});
console.log("Windows crash, restart and checkpoint tests passed");
await run(async (p, app) => {
  await p.getByText("Studio Portfolio", { exact: true }).first().click();
  await p.getByLabel("Speaker notes").fill("Windows note");
  const open = app.waitForEvent("window");
  await p.getByText("Presenter view", { exact: true }).click();
  const notes = await open;
  await notes.getByText("Windows note").waitFor();
  await notes.getByText("Next slide", { exact: true }).click();
  await notes.getByText(/2 \/ 2/).waitFor();
  await notes.getByText("End show").click();
  await p.locator(".present").waitFor({ state: "detached" });
});
await run(async (p) => {
  await p.getByText("Field Notes", { exact: true }).first().click();
  await p.getByTitle("Focus mode").click();
  await p.keyboard.press("Escape");
  await p.getByText("Language & input", { exact: true }).click();
  await p.getByLabel("Document language").selectOption("1");
  await p.locator(".page").press("Control+End");
  await p.keyboard.insertText(" ꯃꯤꯇꯩ বাংলা");
  await p.getByText("Book layout", { exact: true }).click();
  await p.getByLabel("Crop marks").check();
  await p.waitForFunction(
    () => !document.querySelector(".book .primary").disabled,
  );
  const magic = await p.evaluate(async () =>
    Array.from((await window.office.printBytes()).slice(0, 4)),
  );
  assert.deepEqual(magic, [37, 80, 68, 70]);
});
await run(async (p, app) => {
  await app.evaluate(({ dialog }) => {
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: ["C:\\Tests\\Demo.xlsm"],
    });
    dialog.showMessageBox = async () => ({ response: 0 });
  });
  await p.getByText("Open in Microsoft Office", { exact: true }).waitFor();
  assert.match(
    await p.evaluate(() => window.office.officeOriginal()),
    /^(|Microsoft Excel was not found.*)$/,
  );
  console.log(
    "Native Office picker cancellation or missing installation handled",
  );
});
await run(async (p, app) => {
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler("officeOriginal");
    ipcMain.handle("officeOriginal", () => {
      globalThis.officeLaunchAttempted = true;
      throw Error("Microsoft Office integration disabled for standalone tests");
    });
  });
  await scenarios(p, profile, true);
  assert.equal(
    await app.evaluate(() => !!globalThis.officeLaunchAttempted),
    false,
  );
  console.log(
    "Standalone scenarios passed with Microsoft Office launch disabled",
  );
});
