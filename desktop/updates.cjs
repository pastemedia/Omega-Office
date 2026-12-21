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
