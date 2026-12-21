const { promisify } = require("node:util");
const { execFile } = require("node:child_process");
const path = require("node:path");
const fs = require("node:fs/promises");
const os = require("node:os");
async function convert(
  bytes,
  mode,
  root = path.join(process.resourcesPath, "press"),
  exe = path.join(root, "bin", "gswin64c.exe"),
) {
  if (
    !["cmyk", "pdfx", "pdfa"].includes(mode) ||
    !(bytes instanceof Uint8Array) ||
    bytes.length > 268435456 ||
    Buffer.from(bytes.subarray(0, 5)).toString() !== "%PDF-"
  )
    throw Error("Invalid print job");
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "omega-press-"));
  try {
    const archive = mode === "pdfa",
      x = mode === "pdfx";
    const profile = archive ? "default_rgb.icc" : "default_cmyk.icc";
    await fs.copyFile(
      path.join(root, "iccprofiles", profile),
      path.join(dir, "output.icc"),
    );
    await fs.writeFile(path.join(dir, "in.pdf"), bytes);
    const intent = `%!
[ /Title (Omega Office) ${x ? "/GTS_PDFXVersion (PDF/X-3:2002) /Trapped /False" : ""} /DOCINFO pdfmark
[ /_objdef {icc} /type /stream /OBJ pdfmark
[ {icc} << /N ${archive ? 3 : 4} >> /PUT pdfmark
[ {icc} (output.icc) (r) file /PUT pdfmark
[ /_objdef {intent} /type /dict /OBJ pdfmark
[ {intent} << /Type /OutputIntent /S /${archive ? "GTS_PDFA1" : "GTS_PDFX"} /OutputConditionIdentifier (${archive ? "sRGB" : "Custom CMYK"}) /Info (Ghostscript default ${archive ? "RGB" : "CMYK"}) /DestOutputProfile {icc} >> /PUT pdfmark
[ {Catalog} << /OutputIntents [ {intent} ] >> /PUT pdfmark`;
    await fs.writeFile(path.join(dir, "intent.ps"), intent);
    const args = [
      "-dSAFER",
      "--permit-file-read=output.icc",
      "-dBATCH",
      "-dNOPAUSE",
      "-dQUIET",
      "-sDEVICE=pdfwrite",
      "-dEmbedAllFonts=true",
      "-dSubsetFonts=true",
      "-sColorConversionStrategy=" + (archive ? "RGB" : "CMYK"),
      "-sOutputICCProfile=output.icc",
      "-sOutputFile=out.pdf",
    ];
    if (archive) args.push("-dPDFA=2", "-dPDFACompatibilityPolicy=2");
    if (x) args.push("-dPDFX=3", "-dCompatibilityLevel=1.3");
    if (x || archive) args.push("intent.ps");
    args.push("in.pdf");
    await promisify(execFile)(exe, args, {
      cwd: dir,
      timeout: 120000,
      windowsHide: true,
      maxBuffer: 2000000,
    });
    return await fs.readFile(path.join(dir, "out.pdf"));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}
module.exports = { convert };
