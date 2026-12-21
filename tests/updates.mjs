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
