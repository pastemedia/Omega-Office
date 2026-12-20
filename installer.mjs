import fs from "node:fs";
import { execFileSync } from "node:child_process";
const base = "release/win-unpacked/";
const list = fs
  .readdirSync(base, { recursive: true })
  .sort()
  .reverse()
  .map((file) => {
    const op = fs.statSync(base + file).isDirectory() ? "RMDir" : "Delete";
    return op + ' "$INSTDIR\\' + file.replaceAll("/", "\\") + '"';
  });
fs.writeFileSync("release/remove-files.nsh", list.join("\n"));
execFileSync(process.env.MAKENSIS || "makensis", ["installer.nsi"], {
  stdio: "inherit",
});
