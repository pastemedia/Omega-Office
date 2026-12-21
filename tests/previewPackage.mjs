import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import {
  copyFile,
  mkdir,
  readdir,
  readFile,
  writeFile,
} from "node:fs/promises";
import path from "node:path";

async function hash(file) {
  const digest = createHash("sha256");
  for await (const block of createReadStream(file)) digest.update(block);
  return digest.digest("hex");
}
export async function manifest(root) {
  const entries = {};
  async function walk(dir) {
    for (const item of await readdir(dir, { withFileTypes: true })) {
      const file = path.join(dir, item.name);
      if (item.isDirectory()) await walk(file);
      else {
        assert.ok(item.isFile(), "Unexpected package entry " + file);
        entries[path.relative(root, file)] = await hash(file);
      }
    }
  }
  await walk(root);
  return entries;
}
export async function preparePreview() {
  const release = path.resolve("release");
  const app = path.join(release, "win-unpacked");
  const assets = path.join(release, "preview");
  const work = path.join(release, "preview-extracted");
  const installer = path.join(assets, "OmegaOffice-Setup-x64.exe");
  const zip = path.join(assets, "OmegaOffice-Portable-x64.zip");
  const extracted = path.join(work, "installed");
  const portable = path.join(work, "portable");
  const exe = "Omega Office.exe";
  const cert = "OmegaOffice-Preview.cer";
  const seven = (args, cwd = release) =>
    execFileSync("7z", args, { cwd, stdio: ["ignore", "ignore", "inherit"] });
  await mkdir(assets);
  await mkdir(work);
  await copyFile(path.join(release, "OmegaOffice-Setup.exe"), installer);
  await copyFile(path.join(release, cert), path.join(assets, cert));
  seven(["a", "-tzip", "-mx=3", zip, "*"], app);
  seven(["x", "-y", zip, "-o" + portable]);
  seven(["x", "-y", installer, "-o" + work]);
  const payload = path.join(work, "$PLUGINSDIR", "app-64.7z");
  seven(["x", "-y", payload, "-o" + extracted]);
  const signed = await manifest(app);
  assert.ok(signed[exe] && signed[path.join("resources", "app.asar")]);
  for (const dir of [extracted, portable]) {
    const entries = await manifest(dir);
    assert.equal(
      Object.keys(entries).length,
      Object.keys(signed).length,
      "Unexpected package file count",
    );
    for (const [file, digest] of Object.entries(signed))
      assert.equal(entries[file], digest, "Mismatch in " + file);
  }
  console.log(
    "Installer and portable payloads match",
    Object.keys(signed).length,
    "signed build files",
  );
  const version = JSON.parse(await readFile("package.json", "utf8")).version;
  const revision = execFileSync("git", ["rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim();
  execFileSync("git", [
    "archive",
    "--format=zip",
    "-o",
    path.join(assets, "OmegaOffice-Source.zip"),
    revision,
  ]);
  await writeFile(
    path.join(assets, "BUILD.txt"),
    [
      "Omega Office " + version + " Windows x64 self-signed preview",
      "Source https://github.com/pastemedia/Omega-Office/commit/" + revision,
      "Application SHA-256 " + signed[exe],
      "Windows may show an unknown publisher. Keep Windows protections enabled.",
      "The public certificate is for inspection only. Do not install it.",
      "For portable use, extract the entire portable ZIP before starting Omega Office.exe.",
      "Compare Get-FileHash -Algorithm SHA256 output with the hashes in the corresponding GitHub Actions test log.",
    ].join("\r\n") + "\r\n",
  );
  const sums = [];
  for (const file of (await readdir(assets)).sort())
    sums.push((await hash(path.join(assets, file))) + "  " + file);
  const checksums = sums.join("\n") + "\n";
  await writeFile(path.join(assets, "SHA256SUMS"), checksums);
  console.log("Windows preview SHA256SUMS\n" + checksums);
  return { executablePath: path.join(extracted, exe), installer, version };
}
