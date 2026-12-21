import fs from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
const archive = "vendor/gs10081w64.exe";
const url =
  "https://github.com/ArtifexSoftware/ghostpdl-downloads/releases/download/gs10081/gs10081w64.exe";
if (!fs.existsSync(archive)) {
  const r = await fetch(url);
  if (!r.ok) throw Error("Cannot download Ghostscript");
  fs.mkdirSync("vendor", { recursive: true });
  fs.writeFileSync(archive, Buffer.from(await r.arrayBuffer()));
}
if (
  createHash("sha256").update(fs.readFileSync(archive)).digest("hex") !==
  "e661bfbbbbbd3935a5b6f26dd5e5856e3b1434288178a1132be1cdd5fc28adb8"
)
  throw Error("Incorrect Ghostscript checksum");
const files = [
  "bin/gswin64c.exe",
  "bin/gsdll64.dll",
  "iccprofiles/default_cmyk.icc",
  "iccprofiles/default_rgb.icc",
  "doc/COPYING",
];
execFileSync(process.env.SEVENZIP || "7z", [
  "x",
  "-y",
  "-ovendor/press",
  archive,
  ...files,
]);
for (const file of files) fs.accessSync("vendor/press/" + file);
fs.writeFileSync(
  "vendor/press/SOURCE.txt",
  "Ghostscript 10.08.1, GNU AGPL v3. Unmodified programs, profiles and license from " +
    url +
    "\nCorresponding source: https://github.com/ArtifexSoftware/ghostpdl-downloads/releases/tag/gs10081\n",
);
