import React, { useMemo, useState } from "react";
import { Sparkles, Bug, Scissors, X, ArrowRight } from "lucide-react";

const CELL_RE = /(?:'[^']+'!|[A-Za-z0-9_]+!)?\$?[A-Z]{1,3}\$?[1-9][0-9]*(?::\$?[A-Z]{1,3}\$?[1-9][0-9]*)?/g;

export function detectFlashFillValue(source: string, sampleSource: string, sampleTarget: string): string | null {
  const s = sampleSource.trim();
  const t = sampleTarget.trim();
  const v = source.trim();
  if (!s || !t || !v) return null;

  // Case transforms
  if (t === s.toUpperCase() && t !== s) return v.toUpperCase();
  if (t === s.toLowerCase() && t !== s) return v.toLowerCase();
  const toTitle = (str: string) =>
    str.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase());
  if (t === toTitle(s) && t !== s) return toTitle(v);

  // Prefix / Suffix
  if (t.endsWith(s) && t.length > s.length) {
    return t.slice(0, t.length - s.length) + v;
  }
  if (t.startsWith(s) && t.length > s.length) {
    return v + t.slice(s.length);
  }

  // First / Last word (exact or case-transformed)
  const sWords = s.split(/\s+/);
  const vWords = v.split(/\s+/);
  if (sWords.length >= 2) {
    if (t === sWords[0]) return vWords[0] || v;
    if (t.toLowerCase() === sWords[0].toLowerCase()) {
      const w0 = vWords[0] || v;
      if (t === toTitle(sWords[0])) return toTitle(w0);
      if (t === sWords[0].toUpperCase()) return w0.toUpperCase();
      if (t === sWords[0].toLowerCase()) return w0.toLowerCase();
      return w0;
    }
    const sLast = sWords[sWords.length - 1];
    const vLast = vWords[vWords.length - 1] || v;
    if (t === sLast) return vLast;
    if (t.toLowerCase() === sLast.toLowerCase()) {
      if (t === toTitle(sLast)) return toTitle(vLast);
      if (t === sLast.toUpperCase()) return vLast.toUpperCase();
      if (t === sLast.toLowerCase()) return vLast.toLowerCase();
      return vLast;
    }
    if (t === sWords.map((w) => w[0]?.toUpperCase() || "").join(""))
      return vWords.map((w) => w[0]?.toUpperCase() || "").join("");
    if (t === sWords.map((w) => w[0]?.toUpperCase() + ".").join(""))
      return vWords.map((w) => (w[0]?.toUpperCase() || "") + ".").join("");
  }

  // Email local part / domain
  if (s.includes("@") && v.includes("@")) {
    const [sLocal, sDom] = s.split("@");
    const [vLocal, vDom] = v.split("@");
    if (t === sLocal) return vLocal;
    if (t === sDom) return vDom;
  }

  // Slugify
  const slug = (str: string) =>
    str.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (t === slug(s)) return slug(v);

  // Numeric extraction
  const sNums = s.match(/\d+(?:\.\d+)?/);
  const vNums = v.match(/\d+(?:\.\d+)?/);
  if (sNums && t === sNums[0] && vNums) return vNums[0];

  // Delimiter split (e.g. "a,b" -> "a")
  for (const d of [",", "-", "/", "_", "|", ";"]) {
    if (s.includes(d) && v.includes(d)) {
      const sp = s.split(d).map((x) => x.trim());
      const vp = v.split(d).map((x) => x.trim());
      const idx = sp.indexOf(t);
      if (idx >= 0 && vp[idx] !== undefined) return vp[idx];
    }
  }

  return null;
}

export function FormulaDebugger({
  cell,
  raw,
  value,
  cells,
  close,
  jump,
}: {
  cell: string;
  raw: string;
  value: string;
  cells: Record<string, any>;
  close: () => void;
  jump: (ref: string) => void;
}) {
  const [step, setStep] = useState(0);
  const stripQuoted = (formula: string) =>
    formula.replace(/"(?:""|[^"])*"/g, (m) => " ".repeat(m.length));

  const refs = useMemo(() => {
    if (!raw.startsWith("=")) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const m of stripQuoted(raw).matchAll(CELL_RE)) {
      const tok = m[0];
      if (!seen.has(tok)) {
        seen.add(tok);
        out.push(tok);
      }
    }
    return out;
  }, [raw]);

  const substituted = useMemo(() => {
    if (!raw.startsWith("=")) return raw;
    const masked = stripQuoted(raw);
    let out = "";
    let last = 0;
    for (const m of masked.matchAll(CELL_RE)) {
      const idx = m.index ?? 0;
      const tok = m[0];
      out += raw.slice(last, idx);
      const clean = tok.replace(/\$/g, "");
      if (clean.includes(":") || clean.includes("!")) {
        out += tok;
      } else {
        const val = cells[clean];
        if (typeof val === "string" && val.startsWith("=")) {
          out += `[${clean}]`;
        } else {
          out += val !== undefined && val !== "" ? String(val) : "0";
        }
      }
      last = idx + tok.length;
    }
    return out + raw.slice(last);
  }, [raw, cells]);

  const steps = [
    { title: "1. Source formula", text: raw || "(empty)" },
    {
      title: "2. Substitute references",
      text: refs.length ? substituted : raw || "(no cell references)",
    },
    { title: "3. Evaluated result", text: value || "(blank)" },
  ];

  return (
    <div
      style={{
        position: "fixed",
        right: 18,
        bottom: 54,
        zIndex: 620,
        width: 340,
        maxWidth: "92vw",
        background: "var(--panel, #fff)",
        color: "var(--ink, #172033)",
        border: "1px solid #8090a844",
        borderRadius: 12,
        boxShadow: "0 12px 32px #0f1e3633",
        padding: 12,
        fontSize: 13,
      }}
      role="region"
      aria-label="Formula debugger"
    >
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
        <Bug size={15} />
        <strong>Formula Debugger · {cell}</strong>
        <div style={{ flex: 1 }} />
        <button aria-label="Close formula debugger" onClick={close} style={{ minHeight: 0, padding: 3 }}>
          <X size={14} />
        </button>
      </div>
      <div
        style={{
          padding: "8px 10px",
          borderRadius: 8,
          background: "#8090a818",
          fontFamily: "ui-monospace, monospace",
          fontSize: 12,
          marginBottom: 8,
          wordBreak: "break-word",
        }}
      >
        <div style={{ opacity: 0.7, marginBottom: 3, fontFamily: "system-ui" }}>
          {steps[step].title}
        </div>
        <div>{steps[step].text}</div>
      </div>
      <div style={{ display: "flex", gap: 6, marginBottom: refs.length ? 8 : 0 }}>
        <button
          disabled={step === 0}
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          style={{ fontSize: 12, padding: "4px 8px" }}
        >
          Back
        </button>
        <button
          disabled={step >= steps.length - 1}
          onClick={() => setStep((s) => Math.min(steps.length - 1, s + 1))}
          className="primary"
          style={{ fontSize: 12, padding: "4px 8px" }}
        >
          Step <ArrowRight size={12} />
        </button>
      </div>
      {refs.length > 0 && (
        <div style={{ borderTop: "1px solid #8090a828", paddingTop: 6 }}>
          <small style={{ opacity: 0.7 }}>Precedents ({refs.length})</small>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 4 }}>
            {refs.slice(0, 12).map((ref) => {
              const clean = ref.replace(/\$/g, "");
              return (
                <button
                  key={ref}
                  style={{ fontSize: 11, padding: "2px 7px", minHeight: 0 }}
                  onClick={() => {
                    if (!clean.includes(":") && !clean.includes("!")) jump(clean);
                  }}
                >
                  {ref}
                  {!clean.includes(":") && !clean.includes("!") && cells[clean] !== undefined
                    ? ` = ${String(cells[clean]).slice(0, 12)}`
                    : ""}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function SheetProBar({
  onDebug,
  onFlashFill,
  pageBreakMode,
  onTogglePageBreak,
  debugging,
}: {
  onDebug: () => void;
  onFlashFill: () => void;
  pageBreakMode: boolean;
  onTogglePageBreak: () => void;
  debugging: boolean;
}) {
  return (
    <div style={{ display: "inline-flex", alignItems: "center", gap: 4, marginLeft: 8 }}>
      <button
        type="button"
        aria-pressed={debugging}
        title="Step-by-step formula debugger & precedent inspector"
        onClick={onDebug}
        style={{ fontSize: 12, padding: "3px 8px", minHeight: 24 }}
      >
        <Bug size={13} /> Debug
      </button>
      <button
        type="button"
        title="Flash Fill: detect pattern from example row and fill down"
        onClick={onFlashFill}
        style={{ fontSize: 12, padding: "3px 8px", minHeight: 24 }}
      >
        <Sparkles size={13} /> Flash Fill
      </button>
      <button
        type="button"
        aria-pressed={pageBreakMode}
        title="Toggle print page-break preview"
        onClick={onTogglePageBreak}
        style={{ fontSize: 12, padding: "3px 8px", minHeight: 24 }}
      >
        <Scissors size={13} /> Page breaks
      </button>
    </div>
  );
}
