import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
export async function libraryBackup(p, dir, native) {
  const side = (t) =>
    p.locator(".sidebar").getByText(t, { exact: true }).click();
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const dialog = p.getByRole("dialog", { name: "Library backup" });
  const action = (t) =>
    dialog.getByRole("button", { name: t, exact: true }).click();
  const pick = (t) => dialog.getByRole("checkbox", { name: t, exact: true });
  await side("Home");
  const file = path.join(dir, "Library sample.txt");
  fs.writeFileSync(file, "Template content");
  await p.locator("main>input").setInputFiles(file);
  await p.getByLabel("Project name", { exact: true }).waitFor();
  await click("Export");
  await click("Save as template");
  await p.getByLabel("Template name").fill("Library letter");
  await click("Save template");
  await p.locator(".templateDialog").waitFor({ state: "detached" });
  await p.getByTitle("Home", { exact: true }).click();
  await p.evaluate(async () => {
    const db = await new Promise((ok) => {
      const r = indexedDB.open("OmegaOffice");
      r.onsuccess = () => ok(r.result);
    });
    await new Promise((ok, fail) => {
      const tx = db.transaction(["projects", "recovery"], "readwrite");
      const r = tx.objectStore("projects").getAll();
      r.onsuccess = () => {
        const doc = r.result.find((d) => d.name === "Project Budget");
        const history = tx.objectStore("recovery");
        history.put(doc);
        history.put({
          id: [doc.id, doc.time, "Budget plan", "named"],
          project: doc,
        });
        history.put({
          id: [doc.id, doc.time - 100, "Earlier checkpoint", "auto"],
          project: doc,
        });
      };
      tx.oncomplete = ok;
      tx.onabort = fail;
    });
    db.close();
  });
  const names = [
    "Project Budget",
    "Golden Hour",
    "Field Notes",
    "Studio Portfolio",
    "Library letter",
  ];
  await side("Backup & restore");
  await action("Clear");
  for (const name of names) await pick(name).check();
  const target = path.join(dir, "Omega Library.omegabackup");
  const dl = native ? null : p.waitForEvent("download", { timeout: 12000 });
  await action("Save backup");
  if (dl) await (await dl).saveAs(target);
  await dialog.waitFor({ state: "detached" });
  for (let i = 0; i < 120 && !fs.existsSync(target); i++) await delay(100);
  const content = fs.readFileSync(target);
  assert.ok(content.length > 1000);
  const bad = path.join(dir, "Incomplete.omegabackup");
  fs.writeFileSync(bad, content.subarray(0, content.length - 10));
  const restore = async (file) => {
    if (native) return dialog.locator("input[type=file]").setInputFiles(file);
    const chooser = p.waitForEvent("filechooser");
    await action("Open backup to restore");
    await (await chooser).setFiles(file);
  };
  await side("Backup & restore");
  await restore(bad);
  await dialog.getByText(/damaged or unsupported/).waitFor();
  await restore(target);
  await dialog.getByText("Restore copies", { exact: true }).waitFor();
  assert.equal(await dialog.locator(".backupItems label").count(), 5);
  await dialog.getByText("Sheets · 3 saved versions").waitFor();
  await p.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...args) {
      const request = add.apply(this, args);
      if (this.name === "recovery") {
        IDBObjectStore.prototype.add = add;
        this.transaction.abort();
      }
      return request;
    };
  });
  await action("Restore selected copies");
  await dialog.getByText(/No copies were added/).waitFor();
  const records = () =>
    p.evaluate(async () => {
      const db = await new Promise((ok) => {
        const r = indexedDB.open("OmegaOffice");
        r.onsuccess = () => ok(r.result);
      });
      const tx = db.transaction(["projects", "recovery"]);
      const [docs, keys] = await Promise.all(
        ["projects", "recovery"].map(
          (store, i) =>
            new Promise((ok) => {
              const r = i
                ? tx.objectStore(store).getAllKeys()
                : tx.objectStore(store).getAll();
              r.onsuccess = () => ok(r.result);
            }),
        ),
      );
      db.close();
      return docs
        .filter((d) => d.name.includes(" restored"))
        .map((d) => [
          d.name,
          d.type,
          !!d.reusable,
          keys.filter((k) => d.id === (Array.isArray(k) ? k[0] : k)).length,
        ]);
    });
  assert.deepEqual(await records(), []);
  await action("Restore selected copies");
  await dialog.waitFor({ state: "detached" });
  const saved = await records();
  assert.equal(saved.length, 5);
  assert.deepEqual(
    saved.find((d) => d[0] === "Project Budget restored"),
    ["Project Budget restored", 1, false, 3],
  );
  assert.deepEqual(
    saved.find((d) => d[0] === "Library letter restored"),
    ["Library letter restored", 0, true, 0],
  );
  await side("Backup & restore");
  await restore(target);
  await dialog.getByText("Restore copies", { exact: true }).waitFor();
  await action("Clear");
  await pick("Project Budget").check();
  await pick("Include versions and recovery checkpoints").uncheck();
  await action("Restore selected copies");
  await dialog.waitFor({ state: "detached" });
  assert.deepEqual(
    (await records()).find((d) => d[0] === "Project Budget restored 2"),
    ["Project Budget restored 2", 1, false, 0],
  );
  await side("Home");
  console.log(
    "Library backup, four editors, personal templates, named versions, recovery, corrupt file, atomic rollback and selective restore passed",
  );
}
