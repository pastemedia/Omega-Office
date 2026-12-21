const { chooseInstaller, stage, verify } = require("./updateFiles.cjs");
const path = require("node:path");
let asset;
const { app, ipcMain, shell } = require("electron");
const repo = "pastemedia/Omega-Office";
const parts = (tag) =>
  /^v?\d+\.\d+\.\d+$/.test(tag)
    ? tag.replace(/^v/, "").split(".").map(Number)
    : null;
let latest = "",
  pending;
async function check() {
  latest = "";
  asset = undefined;
  const response = await fetch(
    "https://api.github.com/repos/" + repo + "/releases/latest",
    {
      signal: AbortSignal.timeout(10000),
      redirect: "error",
      headers: { "User-Agent": "OmegaOffice-" + app.getVersion() },
    },
  );
  if (response.status === 404) return "";
  if (!response.ok) throw Error("Release check unavailable");
  const release = await response.json();
  const target = parts(release.tag_name),
    current = parts(app.getVersion());
  if (!target || !current || release.draft || release.prerelease) return "";
  const index = target.findIndex((v, i) => v !== current[i]);
  latest = index >= 0 && target[index] > current[index] ? release.tag_name : "";
  if (latest) asset = chooseInstaller(release);
  return latest;
}
ipcMain.handle(
  "checkRelease",
  () =>
    (pending ??= check().finally(() => {
      pending = null;
    })),
);
ipcMain.handle("visitRelease", async () => {
  if (latest)
    await shell.openExternal(
      "https://github.com/" + repo + "/releases/tag/" + latest,
    );
});

let staging, ready;
ipcMain.handle("prepareRelease", async (event, tag) => {
  if (
    !asset ||
    tag !== asset.tag ||
    !app.isPackaged ||
    event.senderFrame !== event.sender.mainFrame
  )
    return false;
  if (!staging) {
    const selected = asset;
    staging = stage(selected, path.join(app.getPath("userData"), "updates"))
      .then((file) => {
        ready = { tag: selected.tag, file };
        return true;
      })
      .finally(() => {
        staging = null;
      });
  }
  await staging;
  return ready?.tag === tag;
});
ipcMain.handle("showRelease", async (event, tag) => {
  if (
    !ready ||
    ready.tag !== tag ||
    tag !== latest ||
    event.senderFrame !== event.sender.mainFrame
  )
    return false;
  const file = ready.file;
  await verify(file, tag);
  shell.showItemInFolder(file);
  return true;
});
