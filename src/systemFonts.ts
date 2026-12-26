import { useCallback, useState } from "react";

export const BASE_FONTS = [
  "Arial",
  "Calibri",
  "Cambria",
  "Candara",
  "Comic Sans MS",
  "Consolas",
  "Constantia",
  "Corbel",
  "Courier New",
  "Georgia",
  "Garamond",
  "Impact",
  "Lucida Sans Unicode",
  "Palatino Linotype",
  "Segoe UI",
  "Tahoma",
  "Times New Roman",
  "Trebuchet MS",
  "Verdana",
  // Bundled Indian-script Noto Sans fonts
  "Noto Sans Devanagari",
  "Noto Sans Bengali",
  "Noto Sans Tamil",
  "Noto Sans Telugu",
  "Noto Sans Kannada",
  "Noto Sans Malayalam",
  "Noto Sans Gujarati",
  "Noto Sans Gurmukhi",
  "Noto Sans Oriya",
  "Noto Sans Meetei Mayek",
];

let cachedFonts: string[] | null = null;

export async function querySystemFonts(): Promise<string[]> {
  if (cachedFonts) return cachedFonts;
  const set = new Set<string>(BASE_FONTS);
  const native = (window as any).office?.listSystemFonts;
  if (typeof native === "function") {
    try {
      const list = await native();
      if (Array.isArray(list)) {
        for (const f of list) {
          if (typeof f === "string" && f.trim()) set.add(f.trim());
        }
      }
    } catch {
      // Fall through to queryLocalFonts() / BASE_FONTS.
    }
  }
  const q = (window as any).queryLocalFonts;
  if (typeof q === "function") {
    try {
      const list = await q();
      for (const f of list || []) {
        if (f?.family && typeof f.family === "string") set.add(f.family);
      }
    } catch {
      // Permission denied or unsupported in this browser context; keep merged list.
    }
  }
  const result = Array.from(set).sort((a, b) => a.localeCompare(b));
  if (result.length > BASE_FONTS.length) cachedFonts = result;
  return result;
}

export function useSystemFonts(extras: Array<string | undefined | null> = []) {
  const [loaded, setLoaded] = useState<string[]>(() => cachedFonts ?? BASE_FONTS);
  const load = useCallback(() => {
    querySystemFonts().then((list) => {
      setLoaded((prev) => (list.length !== prev.length || list.some((f, i) => f !== prev[i]) ? list : prev));
    });
  }, []);
  const fonts = Array.from(
    new Set([...loaded, ...extras.filter((f): f is string => typeof f === "string" && !!f.trim())]),
  ).sort((a, b) => a.localeCompare(b));
  return { fonts, load };
}
