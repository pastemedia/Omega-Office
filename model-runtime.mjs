// Ship a private, isolated interpreter. Downloads happen only at build time.
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";
const root = path.resolve("vendor/model-reader");
const packages = JSON.parse(await fs.readFile("model-runtime.json", "utf8"));
const digest = (data) => createHash("sha256").update(data).digest("hex");
await fs.mkdir("vendor/model-cache", { recursive: true });
for (const { url, sha256 } of packages) {
  const cache = "vendor/model-cache/" + sha256;
  let bytes = await fs.readFile(cache).catch(() => null);
  if (!bytes || digest(bytes) !== sha256) {
    const response = await fetch(url);
    if (!response.ok) throw Error("Model dependency unavailable: " + url);
    bytes = Buffer.from(await response.arrayBuffer());
    if (digest(bytes) !== sha256)
      throw Error("Model dependency checksum failed: " + url);
    await fs.writeFile(cache, bytes);
  }
  const zip = await JSZip.loadAsync(bytes);
  for (const entry of Object.values(zip.files)) {
    if (
      entry.dir ||
      /^(?:numpy|pandas)\/(?:.*\/)?tests?\/|^apsw\/(tests|sqlite_extra_binaries)\//.test(
        entry.name,
      )
    )
      continue;
    const target = path.resolve(root, entry.name);
    if (!target.startsWith(root + path.sep))
      throw Error("Invalid package path");
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, await entry.async("nodebuffer"));
  }
}
await fs.copyFile("desktop/read_model.py", path.join(root, "read_model.py"));
await fs.copyFile("model-runtime.json", path.join(root, "sources.json"));
