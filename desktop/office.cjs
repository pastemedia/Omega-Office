// Only the main process chooses the document and executable. No renderer paths,
// shell associations, macro invocation or changes to Office security settings.
const path = require("node:path");
const fs = require("node:fs/promises");
const { spawn } = require("node:child_process");
const types = new Map([
  ["docx", "Word"],
  ["docm", "Word"],
  ["xlsx", "Excel"],
  ["xlsm", "Excel"],
  ["xlsb", "Excel"],
]);
async function installed(host) {
  const roots = new Set([
    process.env.ProgramW6432,
    process.env.ProgramFiles,
    process.env["ProgramFiles(x86)"],
  ]);
  for (const dir of roots) {
    if (!dir || !path.isAbsolute(dir)) continue;
    for (const sub of ["root/Office16", "Office16", "Office15"]) {
      const exe = path.join(
        dir,
        "Microsoft Office",
        sub,
        host === "Word" ? "WINWORD.EXE" : "EXCEL.EXE",
      );
      if ((await fs.stat(exe).catch(() => null))?.isFile()) return exe;
    }
  }
}
async function openOriginal(win, dialog, find = installed, start = spawn) {
  const choice = await dialog.showOpenDialog(win, {
    title: "Choose an original file for Microsoft Office",
    properties: ["openFile"],
    filters: [{ name: "Word and Excel", extensions: [...types.keys()] }],
  });
  if (choice.canceled || choice.filePaths.length !== 1) return "";
  const file = choice.filePaths[0];
  const host = types.get(path.extname(file).slice(1).toLowerCase());
  if (!host || !/^[a-z]:[\\/]/i.test(file) || file.slice(2).includes(":"))
    return "Choose a local Word or Excel document.";
  const exe = await find(host);
  if (!exe)
    return (
      "Microsoft " + host + " was not found in the standard Office folders."
    );
  const confirm = await dialog.showMessageBox(win, {
    type: "warning",
    buttons: ["Cancel", "Open in " + host],
    defaultId: 0,
    cancelId: 0,
    message: "Open the original in Microsoft " + host + "?",
    detail:
      file +
      "\n\nOffice may run macros or update external connections. Only proceed with a trusted file. Changes made in " +
      host +
      " are separate from Omega projects.",
  });
  if (confirm.response !== 1) return "";
  await new Promise((resolve, reject) => {
    const child = start(exe, [file], {
      shell: false,
      detached: true,
      stdio: "ignore",
    });
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
  return "Sent to Microsoft " + host;
}
module.exports = { openOriginal };
