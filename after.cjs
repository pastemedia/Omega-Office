const fs = require("node:fs");
module.exports = async ({ appOutDir }) => {
  const { NtExecutable, NtExecutableResource, Resource, Data } =
    await import("resedit");
  const file = appOutDir + "/Omega Office.exe";
  const exe = NtExecutable.from(fs.readFileSync(file), { ignoreCert: true });
  const res = NtExecutableResource.from(exe);
  const icon = Data.IconFile.from(fs.readFileSync("public/icons/Office.ico"));
  for (const { id, lang } of Resource.IconGroupEntry.fromEntries(res.entries))
    Resource.IconGroupEntry.replaceIconsForResource(
      res.entries,
      id,
      lang,
      icon.icons.map((i) => i.data),
    );
  for (const vi of Resource.VersionInfo.fromEntries(res.entries)) {
    vi.setStringValues(
      { lang: 1033, codepage: 1200 },
      {
        ProductName: "Omega Office",
        FileDescription: "Omega Office",
        CompanyName: "Omega Office contributors",
        OriginalFilename: "Omega Office.exe",
      },
    );
    vi.setProductVersion(0, 136, 0, 0, 1033);
    vi.outputToResourceEntries(res.entries);
  }
  res.outputResource(exe);
  fs.writeFileSync(file, Buffer.from(exe.generate()));
  const preview = process.env.OMEGA_PREVIEW_ID;
  if (preview && process.env.OMEGA_SIGN_THUMBPRINT)
    throw Error("Conflicting preview and production signing settings");
  if (preview || process.env.OMEGA_SIGN_THUMBPRINT)
    require("node:child_process").execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-File",
        preview ? "preview-sign.ps1" : "desktop/sign.ps1",
        preview ? "-App" : "-File",
        file,
      ],
      { stdio: "inherit" },
    );
};
