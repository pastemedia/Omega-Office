const { createHash } = require("node:crypto");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const fs = require("node:fs/promises");
const path = require("node:path");
const repo = "pastemedia/Omega-Office";
const limit = 500 * 1024 * 1024;

function chooseInstaller(release) {
  if (
    !/^v?\d+\.\d+\.\d+$/.test(release.tag_name) ||
    release.prerelease ||
    release.draft
  )
    return;
  const asset = release.assets?.find(
    (a) =>
      /^OmegaOffice-Setup(?:-x64)?\.exe$/.test(a.name) &&
      a.state === "uploaded" &&
      Number.isSafeInteger(a.size) &&
      a.size > 0 &&
      a.size <= limit &&
      /^sha256:[0-9a-f]{64}$/.test(a.digest),
  );
  if (!asset) return;
  return {
    tag: release.tag_name,
    size: asset.size,
    digest: asset.digest,
    url:
      "https://github.com/" +
      repo +
      "/releases/download/" +
      release.tag_name +
      "/" +
      asset.name,
  };
}

async function download(asset, file) {
  const options = { redirect: "manual", signal: AbortSignal.timeout(300000) };
  let response = await fetch(asset.url, options);
  if ([301, 302, 303, 307, 308].includes(response.status)) {
    const redirect = new URL(response.headers.get("location"));
    if (
      redirect.origin !== "https://release-assets.githubusercontent.com" ||
      redirect.username ||
      redirect.password
    )
      throw Error("Unexpected release host");
    response = await fetch(redirect, options);
  }
  if (response.status !== 200 || !response.body)
    throw Error("Release download failed");
  const handle = await fs.open(file, "wx");
  try {
    let total = 0;
    const hash = createHash("sha256");
    for await (const chunk of response.body) {
      total += chunk.length;
      if (total > asset.size) throw Error("Release size mismatch");
      hash.update(chunk);
      await handle.writeFile(chunk);
    }
    if (total !== asset.size || "sha256:" + hash.digest("hex") !== asset.digest)
      throw Error("Release digest mismatch");
    await handle.sync();
  } finally {
    await handle.close();
  }
}

// Compare trusted Authenticode identities before exposing a staged installer.
// File paths are environment data and never interpolated into the command.
async function verify(file, tag) {
  if (process.platform !== "win32") throw Error("Windows is required");
  const ps = path.join(
    process.env.SystemRoot,
    "System32",
    "WindowsPowerShell",
    "v1.0",
    "powershell.exe",
  );
  const script = [
    "$ErrorActionPreference='Stop'",
    // pwsh-based runners can pass an incompatible PSModulePath to Windows PowerShell.
    'Import-Module "$PSHOME/Modules/Microsoft.PowerShell.Security/Microsoft.PowerShell.Security.psd1" -ErrorAction Stop',
    "$app=Get-AuthenticodeSignature -LiteralPath $env:OMEGA_RUNNING",
    "$pkg=Get-AuthenticodeSignature -LiteralPath $env:OMEGA_UPDATE",
    "if ($app.Status -ne 'Valid' -or $pkg.Status -ne 'Valid' -or !$pkg.TimeStamperCertificate -or $pkg.SignerCertificate.Thumbprint -ne $app.SignerCertificate.Thumbprint) {exit 2}",
    "$version=[System.Diagnostics.FileVersionInfo]::GetVersionInfo($env:OMEGA_UPDATE)",
    "if (([version]$version.ProductVersion).ToString(3) -ne $env:OMEGA_TARGET) {exit 3}",
  ].join("; ");
  await promisify(execFile)(
    ps,
    ["-NoProfile", "-NonInteractive", "-Command", script],
    {
      windowsHide: true,
      timeout: 30000,
      env: {
        ...Object.fromEntries(
          Object.entries(process.env).filter(
            ([key]) => key.toLowerCase() !== "psmodulepath",
          ),
        ),
        PSModulePath: path.join(path.dirname(ps), "Modules"),
        OMEGA_RUNNING: process.execPath,
        OMEGA_UPDATE: file,
        OMEGA_TARGET: tag.replace(/^v/, ""),
      },
    },
  );
}
async function stage(asset, dir) {
  await verify(process.execPath, require("electron").app.getVersion());
  await fs.mkdir(dir, { recursive: true });
  const tmp = await fs.mkdtemp(path.join(dir, "pending-"));
  try {
    const file = path.join(tmp, "Setup.exe");
    await download(asset, file);
    await verify(file, asset.tag);
    const dest = path.join(dir, "OmegaOffice-" + asset.tag + "-Setup.exe");
    await fs.rename(file, dest);
    return dest;
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
}
module.exports = { chooseInstaller, download, stage, verify };
