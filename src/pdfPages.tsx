import React, { useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Files,
  ArrowUp,
  ArrowDown,
  RotateCw,
  Trash2,
  Copy,
  X,
} from "lucide-react";
import type { PDFDocument } from "pdf-lib";
import { download } from "./model";

type Source = {
  pdf: PDFDocument;
  name: string;
  size: number;
  range: string;
  rotation: number;
};
function pages(source: Source) {
  const indices: number[] = [];
  const count = source.pdf.getPageCount();
  for (const chunk of source.range.split(",")) {
    const part = chunk.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!part) return null;
    const first = Number(part[1]),
      last = Number(part[2] || first);
    if (
      Math.min(first, last) < 1 ||
      Math.max(first, last) > count ||
      indices.length + Math.abs(first - last) >= 1000
    )
      return null;
    for (let i = first; ; i += last > first ? 1 : -1) {
      indices.push(i - 1);
      if (i === last) break;
    }
  }
  return indices;
}
export function PdfPages({ notice }) {
  const picker = useRef<HTMLInputElement>(null);
  const [sources, set] = useState<Source[]>([]),
    [busy, wait] = useState(false);
  const ranges = sources.map(pages);
  const count = ranges.reduce((n, range) => n + (range?.length || 0), 0);
  const valid = ranges.every(Boolean) && count > 0 && count <= 1000;
  async function add(files: File[]) {
    if (!files.length) return;
    wait(true);
    try {
      if (
        files.length + sources.length > 24 ||
        [...files, ...sources].reduce((sum, s) => sum + s.size, 0) > 64000000
      )
        throw Error("Choose up to 24 PDF selections totaling at most 64 MB.");
      const { PDFDocument, PDFName } = await import("pdf-lib");
      const added: Source[] = [];
      for (const file of files) {
        const pdf = await PDFDocument.load(await file.arrayBuffer(), {
          updateMetadata: false,
        });
        if (
          !pdf.getPageCount() ||
          pdf.catalog.has(PDFName.of("AcroForm")) ||
          pdf.catalog.has(PDFName.of("Perms"))
        )
          throw Error("Use a nonempty PDF without forms or signatures.");
        added.push({
          name: file.name,
          size: file.size,
          pdf,
          range: "1-" + pdf.getPageCount(),
          rotation: 0,
        });
      }
      set([...sources, ...added]);
    } catch (e) {
      notice(e.message);
    } finally {
      wait(false);
    }
  }
  async function save() {
    if (!valid) return;
    wait(true);
    try {
      const { PDFDocument, degrees } = await import("pdf-lib");
      const result = await PDFDocument.create();
      for (const [i, source] of sources.entries()) {
        const copies = await result.copyPages(source.pdf, ranges[i]);
        for (const page of copies) {
          page.setRotation(
            degrees((page.getRotation().angle + source.rotation) % 360),
          );
          result.addPage(page);
        }
      }
      const bytes = await result.save();
      if (
        (await download(
          "Pages.pdf",
          new Blob([Uint8Array.from(bytes)], { type: "application/pdf" }),
        )) !== false
      )
        set([]);
    } catch (e) {
      notice(e.message);
    } finally {
      wait(false);
    }
  }
  function move(i: number, delta: number) {
    const next = sources.slice();
    next.splice(i + delta, 0, ...next.splice(i, 1));
    set(next);
  }
  const pick = () => picker.current.click();
  return (
    <>
      <input
        type="file"
        hidden
        multiple
        accept=".pdf"
        ref={picker}
        aria-label="PDF sources"
        onChange={(e) => {
          const files = Array.from(e.target.files);
          e.target.value = "";
          add(files);
        }}
      />
      <button disabled={busy} onClick={pick}>
        <Files />
        Organize PDF
      </button>
      {sources.length > 0 &&
        createPortal(
          <div className="shade" onKeyDown={(e) => e.stopPropagation()}>
            <section
              role="dialog"
              aria-label="Organize PDF"
              className="dialog preserve"
            >
              <div className="line10">
                <h2>Organize PDF</h2>
                <div className="grow" />
                <button
                  disabled={busy}
                  title="Close PDF organizer"
                  onClick={() => set([])}
                >
                  <X />
                </button>
              </div>
              <p>
                Choose pages in order, for example 1, 4–6, 3. Use 6–1 to reverse
                a range. Duplicate a selection to rotate just part of a
                document.
              </p>
              <small>
                Creates a separate file. Bookmarks, accessibility tags and
                interactive links may be lost. Use trusted, unsigned PDFs
                without forms.
              </small>
              <fieldset
                disabled={busy}
                style={{ border: 0, margin: 0, padding: 0 }}
              >
                {sources.map((s, i) => {
                  const patch = (changes) =>
                    set(
                      sources.map((v, j) =>
                        i === j ? { ...s, ...changes } : v,
                      ),
                    );
                  return (
                    <div
                      key={i}
                      style={{
                        borderBottom: "1px solid #d9e1eb",
                        paddingBlock: 12,
                      }}
                    >
                      <b style={{ overflowWrap: "anywhere" }}>{s.name}</b> ·{" "}
                      {s.pdf.getPageCount()} pages
                      <div className="line10">
                        <input
                          aria-label={"Page range " + (i + 1)}
                          maxLength={4000}
                          aria-invalid={!ranges[i]}
                          value={s.range}
                          onChange={(e) =>
                            patch({
                              range: e.target.value.replace(/[–—]/g, "-"),
                            })
                          }
                        />
                        <button
                          title="Rotate selection"
                          onClick={() =>
                            patch({ rotation: (s.rotation + 90) % 360 })
                          }
                        >
                          <RotateCw />
                          {s.rotation}°
                        </button>
                        <button
                          title="Move selection up"
                          disabled={!i}
                          onClick={() => move(i, -1)}
                        >
                          <ArrowUp />
                        </button>
                        <button
                          title="Move selection down"
                          disabled={i === sources.length - 1}
                          onClick={() => move(i, 1)}
                        >
                          <ArrowDown />
                        </button>
                        <button
                          title="Duplicate selection"
                          disabled={sources.length >= 24}
                          onClick={() =>
                            set([
                              ...sources.slice(0, i + 1),
                              { ...s },
                              ...sources.slice(i + 1),
                            ])
                          }
                        >
                          <Copy />
                        </button>
                        <button
                          title="Remove selection"
                          onClick={() => set(sources.filter((_, j) => j !== i))}
                        >
                          <Trash2 />
                        </button>
                      </div>
                      {!ranges[i] && (
                        <small role="alert">
                          Check page numbers and range separators.
                        </small>
                      )}
                    </div>
                  );
                })}
                <div className="line10">
                  <button onClick={pick}>Add PDF</button>
                  <div className="grow" />
                  <small>{count} / 1,000 pages</small>
                  <button className="primary" disabled={!valid} onClick={save}>
                    Save PDF copy
                  </button>
                </div>
              </fieldset>
            </section>
          </div>,
          document.body,
        )}
    </>
  );
}
