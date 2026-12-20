const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const path = require("node:path");
let reading = false;
exports.importModel = async (win, dialog) => {
  if (reading) throw Error("Already reading a model");
  reading = true;
  try {
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title: "Import Power Pivot tables from a trusted workbook",
      filters: [{ name: "Excel data model", extensions: ["xlsx", "xlsm"] }],
      properties: ["openFile"],
    });
    if (canceled) return null;
    const file = filePaths[0];
    if (!/^[a-z]:[\\/].+\.xls[mx]$/i.test(file) || file.slice(2).includes(":"))
      throw Error("Choose a local XLSX or XLSM workbook");
    const cwd = path.join(process.resourcesPath, "model-reader");
    const { stdout } = await promisify(execFile)(
      path.join(cwd, "python.exe"),
      ["-I", "-B", "-X", "utf8", path.join(cwd, "read_model.py"), file],
      {
        cwd,
        windowsHide: true,
        timeout: 90000,
        maxBuffer: 25 * 1024 * 1024,
        encoding: "utf8",
      },
    );
    return { name: path.parse(file).name, tables: JSON.parse(stdout) };
  } catch (error) {
    const message = error.stderr?.trim().slice(-240);
    throw Error(
      message ||
        "Could not read this workbook. Choose a supported Excel data model under 256 MB.",
    );
  } finally {
    reading = false;
  }
};
