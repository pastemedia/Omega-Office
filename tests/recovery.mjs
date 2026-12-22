import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
export async function recovery(p, dir, app) {
  const home = () => p.getByTitle("Home", { exact: true }).click();
  const label = (text) => p.getByLabel(text, { exact: true });
  const click = (text) => p.getByText(text, { exact: true }).first().click();
  const saved = () =>
    p.locator(".dochead").getByText("Saved locally", { exact: true }).waitFor();
  const guard = () =>
    p.evaluate(
      () =>
        !window.dispatchEvent(new Event("beforeunload", { cancelable: true })),
    );
  const open = async (name) => {
    const file = path.join(dir, name + ".txt");
    fs.writeFileSync(file, "A clean copy");
    await p.locator("main>input").setInputFiles(file);
    await p.waitForFunction(
      (n) => document.querySelector('[aria-label="Project name"]')?.value === n,
      name,
    );
    await saved();
  };
  await open("Recovery test");
  await p.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const req = put.apply(this, args);
      if (this.name === "projects" && args[0].name === "Recovery test") {
        this.transaction.abort();
        IDBObjectStore.prototype.put = put;
      }
      return req;
    };
  });
  await label("Header").fill("Latest edit");
  await p.locator(".dochead .retrySave").waitFor();
  await home();
  await p.locator(".saveFailures").getByText("Recovery test").waitFor();
  await open("Independent save");
  assert.equal(await guard(), true);
  if (app) {
    await app.evaluate(({ BrowserWindow, dialog }) => {
      const original = dialog.showMessageBoxSync;
      globalThis.cancelClose = false;
      dialog.showMessageBoxSync = (_, opts) => {
        globalThis.cancelClose =
          opts.buttons[0] === "Keep editing" && opts.defaultId === 0;
        dialog.showMessageBoxSync = original;
        return 0;
      };
      BrowserWindow.getAllWindows()[0].close();
    });
    for (
      let i = 0;
      i < 60 && !(await app.evaluate(() => globalThis.cancelClose));
      i++
    )
      await new Promise((r) => setTimeout(r, 100));
    assert.equal(await app.evaluate(() => globalThis.cancelClose), true);
    console.log("Windows unsaved close warning kept the editor open");
  }
  await p.locator(".tabs").getByText("Recovery test", { exact: true }).click();
  assert.equal(await label("Header").inputValue(), "Latest edit");
  await click("Retry save");
  await saved();
  assert.equal(await guard(), false);
  await p.evaluate(async () => {
    const db = await new Promise((ok, fail) => {
      const req = indexedDB.open("OmegaOffice");
      req.onsuccess = () => ok(req.result);
      req.onerror = () => fail(req.error);
    });
    const project = await new Promise((ok, fail) => {
      const req = db.transaction("projects").objectStore("projects").getAll();
      req.onsuccess = () =>
        ok(req.result.find((d) => d.name === "Recovery test"));
      req.onerror = () => fail(req.error);
    });
    if (project.data.header !== "Latest edit")
      throw Error("Retry did not persist the latest content");
    await new Promise((ok, fail) => {
      const tx = db.transaction("recovery", "readwrite");
      const store = tx.objectStore("recovery");
      store.put({ ...project, data: null });
      store.put({
        id: [project.id, project.time - 1, "Earlier checkpoint", "auto"],
        project: {
          ...project,
          data: { ...project.data, header: "Earlier edit" },
        },
      });
      tx.oncomplete = ok;
      tx.onabort = () => fail(tx.error);
    });
    db.close();
  });
  await click("Versions");
  await p.getByText(/This version could not be read/).waitFor();
  await click("Earlier checkpoint");
  await p.locator(".versionDiff").waitFor();
  await p.getByTitle("Close history").click();
  await click("Recover");
  await p.waitForFunction(
    () =>
      document.querySelector('[aria-label="Project name"]')?.value ===
      "Recovery test recovered",
  );
  await saved();
  assert.equal(await label("Header").inputValue(), "Earlier edit");
  await p.locator(".tabs").getByText("Recovery test", { exact: true }).click();
  assert.equal(await label("Header").inputValue(), "Latest edit");
  await home();
  console.log(
    "Aborted autosave, tab isolation, retry persistence and damaged checkpoint fallback passed",
  );
}
