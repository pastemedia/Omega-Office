import { preview } from "vite";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
});
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
server.httpServer.unref();
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  await p.goto(server.resolvedUrls.local[0]);
  await p.getByText("Field Notes", { exact: true }).first().waitFor();
  const html = Array.from(
    { length: 1000 },
    (_, i) =>
      "<p>" +
      (i + 1) +
      ". " +
      "The summer rains reached the valley during the evening. ".repeat(5) +
      "</p>",
  ).join("");
  const data = JSON.stringify({
    type: 0,
    name: "Long document",
    data: { html, margin: 70 },
  });
  await p
    .locator("main>input")
    .setInputFiles({
      name: "Long.omega",
      mimeType: "application/octet-stream",
      buffer: Buffer.from(data),
    });
  await p.getByTitle("Next pages").click();
  assert.equal(await p.locator(".writerRail .minipage").count(), 5);
  console.log(
    await p.locator(".writerRail small").innerText(),
    await p.locator(".writerBar").innerText(),
  );
  await p.locator(".page").press("Control+End");
  await p.keyboard.insertText("Final edit");
  await p.waitForFunction(async () => {
    const db = await new Promise((resolve) => {
      const req = indexedDB.open("OmegaOffice");
      req.onsuccess = () => resolve(req.result);
    });
    const ok = await new Promise((resolve) => {
      const get = db.transaction("projects").objectStore("projects").getAll();
      get.onsuccess = () =>
        resolve(
          get.result.some(
            (d) =>
              d.name === "Long document" && d.data.html.includes("Final edit"),
          ),
        );
    });
    db.close();
    return ok;
  });
  await p.reload();
  await p.getByText("Long document", { exact: true }).first().click();
  await p.locator(".page").waitFor();
  assert.equal(await p.locator(".page p").count(), 1000);
  assert.match(await p.locator(".page p").last().innerText(), /Final edit/);
  await p.getByText("Recover", { exact: true }).click();
  await p.waitForFunction(() =>
    document
      .querySelector('[aria-label="Project name"]')
      ?.value.endsWith(" recovered"),
  );
  assert.doesNotMatch(
    await p.locator(".page p").last().innerText(),
    /Final edit/,
  );
  console.log("Long manuscript editing, save, reopen and recovery passed");
} finally {
  await browser.close();
}
