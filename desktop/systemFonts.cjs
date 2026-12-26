const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const execFileAsync = promisify(execFile);

const SUFFIX_RE = /\s*\((?:TrueType|OpenType|All res|VGA res|8514a res|EGA res)\)\s*$/i;
// Only strip unambiguous style/weight suffixes that are never part of a distinct base family name.
// Preserves names like "Times New Roman", "Arial Narrow", "Arial Black", "Calibri Light", "Roboto Condensed".
const STYLE_RE = /\s+(?:Regular|Bold|Italic|Bold Italic|Oblique|Bold Oblique|Semibold|SemiBold|ExtraBold|ExtraLight|Demibold|DemiBold|Semilight|SemiLight)(?:\s+(?:Italic|Oblique|Bold))?$/i;

function normalizeFamily(raw) {
  let name = raw.replace(SUFFIX_RE, "").trim();
  if (!name || name.startsWith("@") || name.length > 80) return "";
  name = name.replace(STYLE_RE, "").trim();
  if (!name) return "";
  return name;
}

function parseWindowsRegistryOutput(output) {
  const families = new Set();
  for (const line of String(output || "").split(/\r?\n/)) {
    const m = line.match(/^\s{2,}(.+?)\s+(?:REG_SZ|REG_EXPAND_SZ)\s+/);
    if (!m) continue;
    for (const part of m[1].split("&")) {
      const fam = normalizeFamily(part);
      if (fam) families.add(fam);
    }
  }
  return Array.from(families);
}

let cached = null;

async function listSystemFonts() {
  if (cached && cached.length > 0) return cached;
  const set = new Set();
  if (process.platform === "win32") {
    const keys = [
      "HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts",
      "HKCU\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts",
    ];
    for (const key of keys) {
      try {
        const { stdout } = await execFileAsync("reg.exe", ["query", key], {
          windowsHide: true,
          timeout: 5000,
          maxBuffer: 4 * 1024 * 1024,
        });
        for (const fam of parseWindowsRegistryOutput(stdout)) set.add(fam);
      } catch {
        // Key absent or reg.exe unavailable; continue with remaining keys.
      }
    }
  } else {
    try {
      const { stdout } = await execFileAsync("fc-list", [":", "family"], {
        timeout: 4000,
        maxBuffer: 2 * 1024 * 1024,
      });
      for (const line of String(stdout || "").split(/\r?\n/)) {
        for (const part of line.split(",")) {
          const fam = part.trim();
          if (fam && fam.length <= 80) set.add(fam);
        }
      }
    } catch {
      // fc-list not installed; renderer falls back to queryLocalFonts() + BASE_FONTS.
    }
  }
  const result = Array.from(set).sort((a, b) => a.localeCompare(b));
  if (result.length > 0) cached = result;
  return result;
}

module.exports = { listSystemFonts, parseWindowsRegistryOutput };
