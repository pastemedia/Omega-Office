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
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].webContents.forcefullyCrashRenderer(),
  );
  await p
    .getByText("Field Notes", { exact: true })
    .first()
    .waitFor({ timeout: 20000 });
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
