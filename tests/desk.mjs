import "./daxNonblank.mjs";
import "./daxGroups.mjs";
import "./pivotLookup.mjs";
import "./precise.mjs";
import { recovery } from "./recovery.mjs";
import { preview } from "vite";
import { chromium } from "playwright-core";
import { scenarios } from "./scenarios.mjs";
import fs from "node:fs";
const dir = fs.mkdtempSync("/tmp/desk-");
console.log(dir);
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
});
const p = await browser.newPage({ viewport: { width: 1440, height: 920 } });
p.setDefaultTimeout(10000);
p.on("pageerror", console.log);
try {
  await p.goto(server.resolvedUrls.local[0]);
  await p.getByText("Field Notes", { exact: true }).first().waitFor();
  await recovery(p, dir);
  await scenarios(p, dir);
} catch (e) {
  await p.screenshot({ path: dir + "/Failure.png" });
  console.log((await p.locator("body").innerText()).slice(-410));
  throw e;
} finally {
  await browser.close();
  server.httpServer.close();
}
