import React, { useMemo, useState } from "react";
import { Languages, X } from "lucide-react";

export interface IndicScript {
  id: string;
  label: string;
  native: string;
  font: string;
  base: number; // Unicode block start offset (Devanagari = 0x0900)
  custom?: boolean;
  quickChars?: string[];
}

export const INDIC_SCRIPTS: IndicScript[] = [
  { id: "hi", label: "Hindi / Marathi", native: "हिन्दी", font: "Noto Sans Devanagari", base: 0x0900 },
  { id: "bn", label: "Bengali / Assamese", native: "বাংলা", font: "Noto Sans Bengali", base: 0x0980 },
  { id: "pa", label: "Punjabi", native: "ਪੰਜਾਬੀ", font: "Noto Sans Gurmukhi", base: 0x0a00 },
  { id: "gu", label: "Gujarati", native: "ગુજરાતી", font: "Noto Sans Gujarati", base: 0x0a80 },
  { id: "or", label: "Odia", native: "ଓଡ଼ିଆ", font: "Noto Sans Oriya", base: 0x0b00 },
  { id: "ta", label: "Tamil", native: "தமிழ்", font: "Noto Sans Tamil", base: 0x0b80 },
  { id: "te", label: "Telugu", native: "తెలుగు", font: "Noto Sans Telugu", base: 0x0c00 },
  { id: "kn", label: "Kannada", native: "ಕನ್ನಡ", font: "Noto Sans Kannada", base: 0x0c80 },
  { id: "ml", label: "Malayalam", native: "മലയാളം", font: "Noto Sans Malayalam", base: 0x0d00 },
  {
    id: "mni",
    label: "Manipuri (Meetei Mayek)",
    native: "ꯃꯤꯇꯩ",
    font: "Noto Sans Meetei Mayek",
    base: 0xabc0,
    custom: true,
    quickChars: [
      "ꯀ","ꯁ","ꯂ","ꯃ","ꯄ","ꯅ","ꯆ","ꯇ","ꯈ","ꯉ","ꯊ","ꯋ","ꯌ","ꯍ","ꯎ","ꯏ","ꯐ","ꯑ","ꯒ","ꯓ","ꯔ","ꯕ","ꯖ","ꯗ","ꯘ","ꯙ","ꯚ","ꯥ","ꯤ","ু","ꯦ","ꯧ","ꯩ","ꯣ","ꯪ","꯭","꯫"
    ],
  },
];

// Devanagari offsets relative to 0x0900 (shared across all 9 Brahmic Indic blocks!)
const VOWELS: Array<[string, number]> = [
  ["aa", 0x06], ["ii", 0x08], ["uu", 0x0a], ["ee", 0x0f], ["ai", 0x10],
  ["oo", 0x13], ["au", 0x14], ["ri", 0x0b],
  ["a", 0x05], ["i", 0x07], ["u", 0x09], ["e", 0x0f], ["o", 0x13],
];
const MATRAS: Array<[string, number]> = [
  ["aa", 0x3e], ["ii", 0x40], ["uu", 0x42], ["ee", 0x47], ["ai", 0x48],
  ["oo", 0x4b], ["au", 0x4c], ["ri", 0x43],
  ["i", 0x3f], ["u", 0x41], ["e", 0x47], ["o", 0x4b],
];
const CONSONANTS: Array<[string, number]> = [
  ["ksh", -1], // special handled below
  ["kh", 0x16], ["gh", 0x18], ["chh", 0x1b], ["ch", 0x1a], ["jh", 0x1d],
  ["th", 0x25], ["dh", 0x27], ["ph", 0x2b], ["bh", 0x2d], ["sh", 0x36],
  ["ng", 0x19], ["ny", 0x1e],
  ["Th", 0x20], ["Dh", 0x22], ["Sh", 0x37],
  ["k", 0x15], ["g", 0x17], ["c", 0x1a], ["j", 0x1c], ["t", 0x24], ["d", 0x26],
  ["T", 0x1f], ["D", 0x21], ["N", 0x23], ["n", 0x28], ["p", 0x2a], ["f", 0x2b],
  ["b", 0x2c], ["m", 0x2e], ["y", 0x2f], ["r", 0x30], ["l", 0x32], ["L", 0x33],
  ["v", 0x35], ["w", 0x35], ["s", 0x38], ["h", 0x39], ["z", 0x1c], ["q", 0x15],
];

const mapCode = (base: number, offset: number) => String.fromCharCode(base + offset);

export function transliterateIndic(input: string, script: IndicScript): string {
  if (script.custom) return input;
  const b = script.base;
  const halant = mapCode(b, 0x4d);
  let out = "";
  let i = 0;

  while (i < input.length) {
    const rest = input.slice(i);

    // Special conjuncts
    if (rest.startsWith("M")) {
      out += mapCode(b, 0x02); // anusvara
      i++;
      continue;
    }
    if (rest.startsWith("H")) {
      out += mapCode(b, 0x03); // visarga
      i++;
      continue;
    }

    // Check consonants
    let matchedC: [string, number] | null = null;
    for (const entry of CONSONANTS) {
      if (rest.startsWith(entry[0])) {
        matchedC = entry;
        break;
      }
    }
    if (matchedC) {
      const [key, off] = matchedC;
      i += key.length;
      if (off === -1) {
        // ksh -> k + halant + sh(retroflex)
        out += mapCode(b, 0x15) + halant + mapCode(b, 0x37);
      } else {
        out += mapCode(b, off);
      }
      const after = input.slice(i);
      if (after.startsWith("a") && !after.startsWith("aa") && !after.startsWith("ai") && !after.startsWith("au")) {
        i += 1; // inherent vowel 'a'
        continue;
      }
      let matraMatched = false;
      for (const [mk, moff] of MATRAS) {
        if (after.startsWith(mk)) {
          out += mapCode(b, moff);
          i += mk.length;
          matraMatched = true;
          break;
        }
      }
      if (!matraMatched && after.length > 0 && /[A-Za-z]/.test(after[0])) {
        // Add halant between adjacent consonants
        if (CONSONANTS.some(([ck]) => after.startsWith(ck))) {
          out += halant;
        }
      }
      continue;
    }

    // Check standalone vowels
    let matchedV: [string, number] | null = null;
    for (const entry of VOWELS) {
      if (rest.startsWith(entry[0])) {
        matchedV = entry;
        break;
      }
    }
    if (matchedV) {
      out += mapCode(b, matchedV[1]);
      i += matchedV[0].length;
      continue;
    }

    // Punctuation & passthrough
    if (rest.startsWith("||")) {
      out += "\u0965";
      i += 2;
    } else if (rest.startsWith("|")) {
      out += "\u0964";
      i += 1;
    } else {
      out += input[i];
      i++;
    }
  }
  return out;
}

const DEFAULT_QUICK = [
  0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0f, 0x10, 0x13, 0x14,
  0x15, 0x16, 0x17, 0x18, 0x1a, 0x1c, 0x24, 0x25, 0x26, 0x27,
  0x28, 0x2a, 0x2b, 0x2c, 0x2d, 0x2e, 0x2f, 0x30, 0x32, 0x35,
  0x36, 0x38, 0x39, 0x3e, 0x3f, 0x40, 0x41, 0x42, 0x47, 0x4b, 0x4d, 0x02,
];

export function IndianKeyboard({
  open,
  close,
  insert,
}: {
  open: boolean;
  close: () => void;
  insert: (text: string, font: string) => void;
}) {
  const [scriptId, setScriptId] = useState("hi");
  const [roman, setRoman] = useState("");
  const script = INDIC_SCRIPTS.find((s) => s.id === scriptId) || INDIC_SCRIPTS[0];
  const converted = useMemo(
    () => transliterateIndic(roman, script),
    [roman, script],
  );
  const quick = script.quickChars || DEFAULT_QUICK.map((o) => mapCode(script.base, o));

  if (!open) return null;

  const commit = (text: string) => {
    if (!text) return;
    insert(text, script.font);
  };

  return (
    <div
      role="region"
      aria-label="Indian language keyboard"
      style={{
        position: "fixed",
        right: 18,
        bottom: 52,
        zIndex: 660,
        width: 390,
        maxWidth: "94vw",
        background: "var(--panel, #fff)",
        color: "var(--ink, #172033)",
        border: "1px solid #8090a844",
        borderRadius: 14,
        boxShadow: "0 14px 36px #0f1e3633",
        padding: 12,
        fontSize: 13,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
        <Languages size={16} />
        <strong>Indian Keyboard</strong>
        <select
          aria-label="Indian script"
          value={scriptId}
          onChange={(e) => setScriptId(e.target.value)}
          style={{ marginLeft: 6, fontSize: 12, padding: "2px 6px" }}
        >
          {INDIC_SCRIPTS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.native} — {s.label}
            </option>
          ))}
        </select>
        <div style={{ flex: 1 }} />
        <button aria-label="Close Indian keyboard" onClick={close} style={{ minHeight: 0, padding: 3 }}>
          <X size={14} />
        </button>
      </div>

      {!script.custom && (
        <>
          <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
            <input
              type="text"
              aria-label="Phonetic input"
              placeholder="Type e.g. namaste bharat"
              value={roman}
              onChange={(e) => setRoman(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && converted) {
                  e.preventDefault();
                  commit(converted + " ");
                  setRoman("");
                }
              }}
              style={{ flex: 1, fontSize: 13, padding: "6px 8px" }}
            />
            <button
              className="primary"
              disabled={!converted}
              onClick={() => {
                commit(converted);
                setRoman("");
              }}
              style={{ fontSize: 12, padding: "5px 10px" }}
            >
              Insert
            </button>
          </div>
          <div
            aria-label="Converted preview"
            style={{
              minHeight: 30,
              padding: "5px 9px",
              borderRadius: 8,
              background: "#8090a818",
              fontFamily: `"${script.font}", sans-serif`,
              fontSize: 18,
              marginBottom: 8,
            }}
          >
            {converted || "…"}
          </div>
        </>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
        {quick.map((ch, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => commit(ch)}
            style={{
              fontFamily: `"${script.font}", sans-serif`,
              fontSize: 15,
              minWidth: 28,
              height: 28,
              minHeight: 0,
              padding: "0 4px",
              borderRadius: 6,
            }}
          >
            {ch}
          </button>
        ))}
      </div>
    </div>
  );
}
