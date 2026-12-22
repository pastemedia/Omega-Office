import "./press-runtime.mjs";
import "./model-runtime.mjs";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
const url =
  "https://github.com/eugeneware/ffmpeg-static/releases/download/b6.0/ffmpeg-win32-x64.gz";
const ff = "vendor/ffmpeg.exe";
if (!fs.existsSync(ff)) {
  const res = await fetch(url);
  if (!res.ok) throw Error("Cannot download FFmpeg");
  fs.mkdirSync("vendor", { recursive: true });
  fs.writeFileSync(ff, gunzipSync(Buffer.from(await res.arrayBuffer())));
}
if (
  createHash("sha256").update(fs.readFileSync(ff)).digest("hex") !==
  "e9fd5e711debab9d680955fc1e38a2c1160fd280b144476cc3f62bc43ef49db1"
)
  throw Error("Incorrect FFmpeg checksum");
const seen = new Set();
let notices =
  "Omega Office 1.2.1 · GPL-3.0-or-later\n\nIncludes a private CPython runtime, PBIXRay and dependencies. See resources/model-reader for licenses and sources.json.\nIncludes a separate Ghostscript 10.08.1 executable, AGPL v3. See resources/press/SOURCE.txt and doc/COPYING.\nIncludes FFmpeg from " +
  url +
  " (GPL build). See https://ffmpeg.org/ and https://github.com/eugeneware/ffmpeg-static for source and build information.\n";
function include(pkg, base = ".") {
  let folder = path.join(base, "node_modules", pkg);
  if (!fs.existsSync(folder)) folder = path.join("node_modules", pkg);
  if (!fs.existsSync(folder) || seen.has(folder)) return;
  seen.add(folder);
  let p = JSON.parse(fs.readFileSync(path.join(folder, "package.json")));
  notices +=
    "\n\n" +
    p.name +
    " " +
    p.version +
    " · " +
    JSON.stringify(p.license) +
    " · https://www.npmjs.com/package/" +
    p.name +
    "/v/" +
    p.version +
    "\n";
  for (let f of fs
    .readdirSync(folder)
    .filter((n) => /^(licen[cs]e|copying|notice)([.-]|$)/i.test(n))) {
    const filename = path.join(folder, f);
    if (fs.statSync(filename).isFile())
      notices += fs.readFileSync(filename, "utf8") + "\n";
  }
  for (const dep in p.dependencies) include(dep, folder);
}
for (const name of [
  "@fontsource/tinos",
  "@fontsource/arimo",
  "react",
  "react-dom",
  "lucide-react",
  "papaparse",
  "jszip",
  "hyperformula",
  "mammoth",
  "cfb",
  "pptxgenjs",
  "docx",
  "exceljs",
  "@e965/xlsx",
  "echarts",
  "dompurify",
  "dictionary-en",
  "dictionary-es",
  "dictionary-fr",
  "nspell",
  "diff",
  "pdf-lib",
])
  include(name);
fs.writeFileSync("THIRD-PARTY.txt", notices.replace(/[ \t]+(?=\r?$)/gm, ""));
