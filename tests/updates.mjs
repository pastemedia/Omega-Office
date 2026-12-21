import { createRequire } from "node:module";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const handlers = {},
  opened = [];
let release;
const original = globalThis.fetch,
  electron = require.resolve("electron"),
  old = require.cache[electron];
try {
  require.cache[electron] = {
    exports: {
      app: { getVersion: () => "0.39.0" },
      ipcMain: { handle: (k, v) => (handlers[k] = v) },
      shell: { openExternal: (url) => opened.push(url) },
    },
  };
  globalThis.fetch = async (url) => {
    assert.equal(
      url,
      "https://api.github.com/repos/pastemedia/Omega-Office/releases/latest",
    );
    return { ok: true, json: async () => release };
  };
  require("../desktop/updates.cjs");
  await handlers.visitRelease();
  for (const tag of [
    "v0.8.0",
    "v0.39.0",
    "v0.39.1-beta",
    "https://example.org",
    "v0.40.0/../../file",
  ]) {
    release = { tag_name: tag };
    assert.equal(await handlers.checkRelease(), "");
  }
  release = { tag_name: "v0.40.0", prerelease: true };
  assert.equal(await handlers.checkRelease(), "");
  assert.equal(opened.length, 0);
  release = { tag_name: "v0.39.1" };
  assert.equal(await handlers.checkRelease(), "v0.39.1");
  await handlers.visitRelease();
  assert.deepEqual(opened, [
    "https://github.com/pastemedia/Omega-Office/releases/tag/v0.39.1",
  ]);
  console.log(
    "Release metadata, version ordering and fixed release destination passed",
  );
} finally {
  globalThis.fetch = original;
  if (old) require.cache[electron] = old;
  else delete require.cache[electron];
  delete require.cache[require.resolve("../desktop/updates.cjs")];
}

import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
const { chooseInstaller, download } = require("../desktop/updateFiles.cjs");
const bytes = Buffer.from("synthetic installer fixture");
const asset = {
  state: "uploaded",
  name: "OmegaOffice-Setup.exe",
  size: bytes.length,
  digest: "sha256:" + createHash("sha256").update(bytes).digest("hex"),
};
const pick = (a) => chooseInstaller({ tag_name: "v0.42.0", assets: [a] });
const selected = pick(asset);
assert.equal(
  selected.url,
  "https://github.com/pastemedia/Omega-Office/releases/download/v0.42.0/OmegaOffice-Setup.exe",
);
for (const patch of [
  { size: -1 },
  { size: 650000000 },
  { digest: null },
  { name: "other.exe" },
  { state: "pending" },
])
  assert.equal(pick({ ...asset, ...patch }), undefined);
const dir = await mkdtemp(path.join(tmpdir(), "omega-updates-"));
try {
  globalThis.fetch = async () => new Response(bytes);
  await download(selected, path.join(dir, "valid"));
  assert.deepEqual(await readFile(path.join(dir, "valid")), bytes);
  await assert.rejects(
    download({ ...selected, digest: "bad" }, path.join(dir, "invalid")),
    /digest/,
  );
  await assert.rejects(
    download({ ...selected, size: 5 }, path.join(dir, "oversized")),
    /size/,
  );
  globalThis.fetch = async () => Response.redirect("https://example.com/other");
  await assert.rejects(download(selected, path.join(dir, "redirect")), /host/);
  console.log(
    "Installer selection, release host, size and digest checks passed",
  );
} finally {
  globalThis.fetch = original;
  await rm(dir, { recursive: true, force: true });
}
