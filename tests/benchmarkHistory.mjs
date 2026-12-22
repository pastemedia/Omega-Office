import { preview } from "vite";
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { sheetHistory } from "./sheetHistory.mjs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "omega-history-"));
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
let browser;
try {
  browser = await chromium.launch({
    args: ["--enable-precise-memory-info", "--js-flags=--expose-gc"],
    executablePath: process.env.CHROME || "/usr/bin/chromium",
  });
  const p = await browser.newPage({ viewport: { width: 1440, height: 920 } });
  await p.goto(server.resolvedUrls.local[0]);
  await p.getByText("Field Notes", { exact: true }).first().waitFor();
  await sheetHistory(p, dir, true);
} finally {
  await browser?.close();
  server.httpServer.close();
  fs.rmSync(dir, { recursive: true, force: true });
}
