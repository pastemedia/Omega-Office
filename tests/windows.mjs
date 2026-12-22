import { videoOutput } from "./videoOutput.mjs";
import "./daxNonblank.mjs";
import "./daxGroups.mjs";
import "./pivotLookup.mjs";
import "./precise.mjs";
import "./largeSheet.mjs";
import "./daxModifiers.mjs";
import { modelCopy } from "./modelCopy.mjs";
import "./daxFinance.mjs";
import "./daxBalances.mjs";
import "./spillReferences.mjs";
import "./variableArrays.mjs";
import "./textSplit.mjs";
import "./recursion.mjs";
import "./arrayHelpers.mjs";
import "./localFormula.mjs";
import { recovery } from "./recovery.mjs";
import { verifySupplier } from "./modelSnapshot.mjs";
import "./modelCatalog.mjs";
import { preparePreview } from "./previewPackage.mjs";
import { execFileSync } from "node:child_process";
import "./office-launch.mjs";
import "./updates.mjs";
import "./financial.mjs";
import "./lookups.mjs";
import "./daxVariables.mjs";
import "./daxPeriods.mjs";
import "./daxRank.mjs";
import "./daxLookup.mjs";
import "./macroNavigation.mjs";
import { verify } from "../desktop/updateFiles.cjs";
import { scenarios } from "./scenarios.mjs";
// Launch the packaged app using a temporary Windows user data directory.
import { _electron as electron } from "playwright-core";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, statSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
if (process.platform !== "win32") throw Error("Run on a Windows x64 machine");
const profile = mkdtempSync(path.join(tmpdir(), "omega-test-"));
const preview =
  process.env.OMEGA_TEST_PREVIEW === "true" ? await preparePreview() : null;
const executablePath =
  preview?.executablePath ??
  path.resolve("release/win-unpacked/Omega Office.exe");
// A plain fixture with an executable suffix must fail Authenticode validation.
const unsigned = path.join(profile, "unsigned.exe");
writeFileSync(unsigned, "test fixture");
await assert.rejects(verify(unsigned, "v0.42.0"), (e) => e.code === 2);
console.log("Unsigned update refused by Windows signature checks");
if (preview) {
  await assert.rejects(
    verify(preview.installer, "v" + preview.version),
    (e) => e.code === 2,
  );
  console.log(
    "Self-signed preview rejected by update trust check. Testing extracted installer payload.",
  );
} else {
  const signingTest = mkdtempSync(path.join(tmpdir(), "omega-signing-"));
  try {
    execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-File",
        "preview-sign.ps1",
        "-TestDirectory",
        signingTest,
      ],
      {
        stdio: "inherit",
        env: Object.fromEntries(
          Object.entries(process.env).filter(
            ([key]) => key.toLowerCase() !== "psmodulepath",
          ),
        ),
      },
    );
    await assert.rejects(
      verify(path.join(signingTest, "OmegaOffice-Setup.exe"), "v0.52.0"),
      (e) => e.code === 2,
    );
    console.log(
      "Self-signed preview app and installer matched and untrusted update refused",
    );
  } finally {
    rmSync(signingTest, { recursive: true, force: true });
  }
}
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
    // The crash test replaces the renderer target. Inspect the live main
    // window rather than the original Playwright page during teardown.
    await app.evaluate(async ({ BrowserWindow }) => {
      const wc = BrowserWindow.getAllWindows()[0].webContents;
      const until = Date.now() + 15000;
      while (!(await wc.executeJavaScript(
        'window.dispatchEvent(new Event("beforeunload", {cancelable:true}))',
      ))) {
        if (Date.now() > until)
          throw Error("A local save is still pending or failed before test exit");
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    });
  } finally {
    // A failed assertion must not strand the CI runner on a native dialog.
    // Only the isolated temporary test profile is closed here.
    await app.evaluate(({ dialog }) => {
      dialog.showMessageBoxSync = () => 1;
    }).catch(() => {});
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
  await app.evaluate(({ dialog }, dir) => {
    dialog.showSaveDialog = async (_, options) => ({
      filePath:
        dir +
        "\\" +
        (options.defaultPath === "Inherited.docx"
          ? "Linked.docx"
          : options.defaultPath === "Theme.docx"
            ? "StyledTable.docx"
            : options.defaultPath === "Forecast.xlsx"
              ? "Regression.xlsx"
              : options.defaultPath),
    });
  }, profile);
  await p.getByText("Field Notes", { exact: true }).first().click();
  const tab = (t) =>
    p.locator(".wrNav nav").getByText(t, { exact: true }).click();
  const page = p.locator(".manuscriptStage .page");
  await page.press("Control+End");
  await app.evaluate(({ clipboard, dialog }) => {
    globalThis.originalDialog = dialog.showMessageBox;
    clipboard.write({ html: "<b>Rich sample</b>", text: "Plain sample" });
    dialog.showMessageBox = async () => ({ response: 0 });
  });
  await p.getByLabel("Paste options").selectOption("Text");
  await page
    .getByText(/Plain sample/)
    .first()
    .waitFor({ timeout: 5000 })
    .catch(async () => assert.match(await page.innerText(), /Plain sample/));
  await tab("Insert");
  const count = await page.locator("img").count();
  await p.getByTitle("Screenshot", { exact: true }).click();
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = globalThis.originalDialog;
    delete globalThis.originalDialog;
  });
  assert.equal(await page.locator("img").count(), count);
  await tab("View");
  const ready = app.waitForEvent("window");
  await p.getByTitle("New window", { exact: true }).click();
  const reader = await ready;
  await reader
    .locator("article")
    .getByText(/Plain sample/)
    .first()
    .waitFor({ timeout: 5000 })
    .catch(async () =>
      assert.match(await reader.locator("article").innerText(), /Plain sample/),
    );
  await p.bringToFront();
  await page.press("Control+End");
  await p.keyboard.insertText("Live refresh");
  await reader.waitForFunction(() =>
    document.querySelector("article").innerText.includes("Live refresh"),
  );
  await reader.getByText("Exit reader").click();
  await p
    .getByTitle("Arrange all", { exact: true })
    .waitFor({ state: "detached" });
  await p.getByTitle("Home", { exact: true }).click();
  console.log(
    "Native paste, capture cancellation and live reading window passed",
  );
  try {
    await videoOutput(p, profile, path.join(path.dirname(executablePath), "resources", "ffmpeg.exe"));
  } catch (error) {
    for (const name of readdirSync(tmpdir()).filter(n => /^omega-[a-zA-Z0-9]{6}$/.test(n))) {
      const file = path.join(tmpdir(), name, "out.mp4");
      if (existsSync(file)) console.log("MP4 staging bytes", statSync(file).size);
    }
    console.log("FFmpeg processes", execFileSync("tasklist.exe", ["/fi", "imagename eq ffmpeg.exe", "/nh"], {encoding:"utf8"}));
    console.log("MP4 destination files", readdirSync(profile).filter(n => /mp4|\.tmp$/i.test(n)));
    throw error;
  }
  await recovery(p, profile, app);
  await scenarios(p, profile, true);
  // Test-only download. The packaged reader has no dependency on the network.
  const sample = await fetch(
    "https://raw.githubusercontent.com/Hugoberry/pbixray/9a43a221bb36eac5b6dc256eb0cf22ac1fc93f12/data/null_data_id.xlsx",
  );
  assert.ok(sample.ok);
  const bytes = Buffer.from(await sample.arrayBuffer());
  assert.equal(
    createHash("sha256").update(bytes).digest("hex"),
    "ab272fa10bcf4cffd1a5eab89c47776e7ee49e31875f01cc6b72b76129529fa6",
  );
  const fixture = path.join(profile, "Model test.xlsx");
  writeFileSync(fixture, await modelCopy(p, profile, true, bytes));
  await app.evaluate(({ dialog }, file) => {
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [file],
    });
  }, fixture);
  await p.getByTitle("Home", { exact: true }).click();
  await p.getByText("Import Power Pivot", { exact: true }).click();
  const table = p.locator(".sheetTabs").getByText("TheTable", { exact: true });
  await Promise.race([
    table.waitFor({ timeout: 100000 }),
    p
      .locator(".toast")
      .filter({ hasText: /Error|Could not read/ })
      .waitFor({ timeout: 100000 })
      .then(async () => {
        throw Error(await p.locator(".toast").innerText());
      }),
  ]);
  assert.equal(await p.getByLabel("B2", { exact: true }).inputValue(), "5");
  assert.equal(await p.getByLabel("C3", { exact: true }).inputValue(), "30");
  await p.locator(".sheetTabs").getByText("Measures", { exact: true }).click();
  assert.equal(
    await p.getByLabel("B2", { exact: true }).inputValue(),
    "__XL_Count TheTable",
  );
  await table.click();
  await p.getByText("Data", { exact: true }).first().click();
  await p.getByText("Data model", { exact: true }).first().click();
  assert.equal(
    await p.getByLabel("Model range", { exact: true }).inputValue(),
    "A1:F501",
  );
  await p.getByText("Grand total", { exact: true }).waitFor();
  console.log(
    "Native Excel Power Pivot binary decoded offline using bundled reader, 500 rows and measure metadata verified",
  );
  await p
    .getByRole("dialog", { name: "Data model" })
    .getByText("Cancel", { exact: true })
    .click();
  // Export before creating a report. The original binary is never needed
  // again to recover the measure catalog from this offline snapshot.
  const snapshot = path.join(profile, "Catalog from model.xlsx");
  await p.getByLabel("Project name", { exact: true }).fill("Catalog from model");
  await p.getByText("Export", { exact: true }).first().click();
  await p.getByText("XLSX with Omega reports", { exact: true }).click();
  for (let i = 0; i < 200 && !existsSync(snapshot); i++)
    await new Promise((resolve) => setTimeout(resolve, 100));
  assert.ok(existsSync(snapshot));
  await p.getByTitle("Home", { exact: true }).click();
  await p.locator("main>input").setInputFiles(snapshot);
  await table.click();
  await p.getByText("Data", { exact: true }).first().click();
  await p.getByText("Data model", { exact: true }).first().click();
  assert.equal(await p.getByLabel("Model range").inputValue(), "A1:F501");
  await p.getByLabel("Imported measure").selectOption({ label: "__XL_Count TheTable" });
  await p.getByText("Add to preview", { exact: true }).click();
  const modelDialog = p.getByRole("dialog", { name: "Data model" });
  assert.equal(await modelDialog.locator("tr").last().locator("td").last().innerText(), "500");
  await modelDialog.getByText("Cancel", { exact: true }).click();
  console.log("Power Pivot binary to editable XLSX catalog, imported measure and 500-row recount passed");
  await p.getByTitle("Home", { exact: true }).click();
  const supplier = await fetch(
    "https://raw.githubusercontent.com/Hugoberry/pbixray/9a43a221bb36eac5b6dc256eb0cf22ac1fc93f12/data/Supplier%20Quality%20Analysis%20Sample-no-PV.xlsx",
  );
  assert.ok(supplier.ok);
  const supplierData = Buffer.from(await supplier.arrayBuffer());
  assert.equal(
    createHash("sha256").update(supplierData).digest("hex"),
    "0bf6079ea5345f31ba186bf7cfdf8db79cd2f8b673a9065919615583803ec43a",
  );
  writeFileSync(fixture, supplierData);
  await p.getByText("Import Power Pivot", { exact: true }).click();
  await verifySupplier(p);
  assert.equal(
    await app.evaluate(() => !!globalThis.officeLaunchAttempted),
    false,
  );
  console.log(
    "Standalone scenarios passed with Microsoft Office launch disabled",
  );
});
