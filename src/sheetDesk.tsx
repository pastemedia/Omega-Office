import { validName } from "./localFormula";
import { FunctionManager } from "./functionManager";
import { functionLookup } from "./workbookFunctions";
import { totalColumns, totalFunctions, totalsPatch } from "./tableTotals";
import { Macros } from "./macros";
import { Model } from "./dataModel";
import { GoalSeek, PasteSpecial } from "./sheetActions";
import { Query } from "./query";
import { hiddenSheet } from "./sheetProtection";
import React, { useState, useEffect, useRef } from "react";
import { FileSpreadsheet, X } from "lucide-react";
import { rectangle, inside, intersects } from "./ranges";
import { plans, business } from "./business";
import {
  keyAt,
  changeStructure,
  cleanRows,
  each,
  editing,
  extend,
  setChecked,
  checkRange,
} from "./workbookTools";
import { chartTypes } from "./visuals";
import { formulaNames } from "./engine";
import { column, letter, rowNum } from "./coordinates";
import { display } from "./analysis";

export function addChart(s, r, kind, name, change) {
  checkRange(r);
  if (r.x === r.right || r.y === r.bottom || r.right - r.x > 8)
    throw Error("Select headings, labels and one to eight series");
  const i = s.visuals?.length || 0;
  change({
    visuals: [
      ...(s.visuals || []),
      {
        ref: r.ref,
        title: name || kind,
        kind,
        legend: true,
        secondary: kind === "Combo",
        left: Math.max(12, innerWidth - 525 - (i % 6) * 32),
        top: 24 + (i % 6) * 32,
        w: 475,
        h: 325,
      },
    ],
  });
}
const scripts = [
  [
    "Meitei Mayek",
    "mni-Mtei",
    "ꯀꯁꯂꯃꯄꯅꯆꯇꯈꯉꯊꯋꯌꯍꯎꯏꯐꯑꯒꯓꯔꯕꯖꯗꯘꯙꯚꯛꯜꯝꯞꯟꯠꯡꯢꯣꯤꯥꯦꯧꯨꯩꯪ꯫꯬꯭",
    44016,
  ],
  [
    "Bengali",
    "bn",
    "অআইঈউঊঋএঐওঔকখগঘঙচছজঝঞটঠডঢণতথদধনপফবভমযরলশষসহড়ঢ়য়ৎংঃঁািীুূৃেৈোৌ্",
    2534,
  ],
  ["Hindi", "hi", "अआइईउऊऋएऐओऔकखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसहंःँािीुूृेैोौ्", 2406],
  ["English", "en-IN", "", 48],
];
scripts.push(
  ["Assamese", "as", scripts[1][2] + "ৰৱ", 2534],
  ["Manipuri · Bengali", "mni-Beng", scripts[1][2], 2534],
);
export function Desk({
  tool,
  setTool,
  cell,
  selected,
  s,
  change,
  data,
  update,
  index,
  idx,
  values,
  notice,
  write,
  resizeColumn,
  resizeRow,
  printPreview,
}) {
  const [ref, setRef] = useState(selected.ref),
    r = rectangle(ref);
  useEffect(() => {
    setRef(selected.ref);
  }, [selected.ref, tool, idx]);
  const [tableName, setTableName] = useState("");
  const [followSpill, setFollowSpill] = useState(false);
  const [name, rename] = useState(""),
    [kind, chart] = useState("Column"),
    [func, fn] = useState(""),
    [formula, edit] = useState(""),
    [language, setLang] = useState(0),
    [colour, pick] = useState("#147759");
  const [opts, setOpts] = useState({
    find: "",
    replacement: "",
    sort: selected.x,
    then: "",
    header: true,
    desc: false,
    separator: ",",
    lang: s.locale || "en-IN",
  });
  const patch = (o) => setOpts({ ...opts, ...o });
  const [fill, target] = useState(""),
    [series, sequence] = useState(false);
  const close = () => setTool("");
  function act(f) {
    try {
      f();
    } catch (e) {
      notice(e.message);
    }
  }
  function button(title, task, cls = "") {
    return (
      <button className={cls} key={title} onClick={() => act(task)}>
        {title}
      </button>
    );
  }
  const input = (label, v, set, type = "text") => (
    <label>
      {label}
      <input
        aria-label={label}
        type={type}
        value={v}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
  const select = (label, v, vals, set) => (
    <label>
      {label}
      <select
        aria-label={label}
        value={v}
        onChange={(e) => set(e.target.value)}
      >
        {vals.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </label>
  );
  const tick = (label, v, set) => (
    <label>
      {label}
      <input
        type="checkbox"
        checked={!!v}
        onChange={(e) => set(e.target.checked)}
      />
    </label>
  );
  const [model, modelMode] = useState(false);
  const [query, transform] = useState(false);
  function append(a) {
    update([...data, a]);
    index(data.length);
    close();
  }
  const locked = (s.locked || []).some((m) =>
    inside(rectangle(m), column(cell), rowNum(cell) - 1),
  );
  function style(p) {
    const styles = { ...s.styles };
    each(r, (k, x, y) => (styles[k] = { ...styles[k], ...p(x, y) }));
    change({ styles });
  }
  const columns = r
    ? Array.from({ length: Math.min(200, r.right - r.x + 1) }, (_, i) => [
        r.x + i,
        letter(r.x + i),
      ])
    : [];
  const print = s.printSettings || {};
  function page(o) {
    change({ printSettings: { ...print, ...o } });
  }
  const [lang, locale, letters, zero] = scripts[language] as any;
  return (
    <aside className="desk panel">
      <div className="row">
        <h2>{tool}</h2>
        <div className="grow" />
        <button title="Close sheet tools" onClick={close}>
          <X />
        </button>
      </div>
      {!["Business", "Sheets", "Language"].includes(tool) &&
        input("Range", ref, (v) => setRef(v.toUpperCase()))}
      {tool === "Cells" && (
        <>
          <PasteSpecial {...{ data, idx, values, r, change, notice }} />
          <h3>Fill & protect</h3>
          {input("Extend to", fill, (v) => target(v.toUpperCase()))}
          {tick("Continue number series", series, sequence)}
          {button(
            "Apply fill",
            () => {
              checkRange(r);
              if (
                !rectangle(fill) ||
                fill.includes(":") ||
                column(fill) < r.right ||
                rowNum(fill) - 1 < r.bottom
              )
                throw Error("Choose a final cell below or to the right");
              change(extend(data, idx, r, fill, series));
            },
            "chosen",
          )}
          {button(locked ? "Unlock selected cell ranges" : "Lock range", () => {
            checkRange(r);
            change({
              locked: locked
                ? s.locked.filter(
                    (m) =>
                      !inside(rectangle(m), column(cell), rowNum(cell) - 1),
                  )
                : [...(s.locked || []), r.ref],
            });
          })}
          <small>
            Locks prevent accidental edits in Omega. They do not encrypt the
            workbook.
          </small>
          <h3>Rows & columns</h3>
          <div className="deskButtons">
            {["Insert row", "Insert column", "Delete row", "Delete column"].map(
              (action) =>
                button(action, () => {
                  if (
                    action.startsWith("Delete") &&
                    !window.confirm(action + " at " + cell + "?")
                  )
                    return;
                  update(changeStructure(data, idx, action, cell));
                }),
            )}
          </div>
          {button("AutoFit selected columns", () => {
            checkRange(r);
            const widths = [...(s.widths || [])];
            for (let x = r.x; x <= r.right; x++) {
              let max = 7;
              for (const i of Object.keys(values))
                max = Math.max(
                  max,
                  String(display(values[i]?.[x], s.formats?.[keyAt(x, +i)]))
                    .length + 3,
                );
              widths[x] = Math.min(max, 65);
            }
            change({ widths });
          })}
          {button(
            s.freeze ? "Unfreeze panes" : "Freeze first row & column",
            () =>
              change({
                freeze: s.freeze
                  ? null
                  : {
                      state: "frozen",
                      xSplit: 1,
                      ySplit: 1,
                      topLeftCell: "B2",
                    },
              }),
          )}
          {button("Freeze above and left", () => {
            checkRange(r);
            if (!r.x && !r.y)
              throw Error("Choose a cell below or to the right of A1");
            if (r.x > 8 || r.y > 20)
              throw Error("Freeze up to 8 columns and 20 rows");
            if (
              s.merges?.some((m) => {
                const a = rectangle(m);
                return a.x < r.x && a.right >= r.x;
              })
            )
              throw Error("Unmerge cells across the freeze boundary first");
            change({
              freeze: {
                state: "frozen",
                xSplit: r.x,
                ySplit: r.y,
                topLeftCell: r.a,
              },
            });
          })}
          <small>
            Use the first cell of Range as the first scrolling cell. Choose A2
            for the top row or B1 for the first column.
          </small>
          <h3>Styles</h3>
          {input("Accent", colour, pick, "color")}
          {button("Banded rows", () =>
            style((x, y) => ({
              color: y === r.y ? "#ffffff" : "#162e40",
              background:
                y === r.y ? colour : (y - r.y) % 2 ? "#f1f6fa" : "#ffffff",
              fontWeight: y === r.y ? "bold" : "normal",
            })),
          )}
          {input("Excel table name", tableName, setTableName)}
          {button("Format as Excel table", () => {
            editing(s, r);
            if (r.bottom === r.y) throw Error("Include a header and data rows");
            const headings = columns.map(([x]) => s.cells[keyAt(x, r.y)]);
            if (
              headings.length !== r.right - r.x + 1 ||
              headings.some(
                (v) => typeof v !== "string" || !v.trim() || v.startsWith("="),
              ) ||
              new Set(headings.map((h) => h.toLowerCase())).size !==
                headings.length
            )
              throw Error("Use distinct text headers, up to 200 columns");
            const styles = { ...s.styles };
            each(
              r,
              (k, x, y) =>
                (styles[k] = {
                  ...styles[k],
                  color: y === r.y ? "#ffffff" : "#183346",
                  background:
                    y === r.y ? colour : (y - r.y) % 2 ? "#ebf6f2" : "#ffffff",
                }),
            );
            const tables = s.tables ?? [];
            if (tables.some((t) => intersects(r, rectangle(t.ref))))
              throw Error("Select cells outside existing tables");
            const used = new Set(
              data
                .flatMap((a) => [
                  ...(a.tables ?? []).map((t) => t.name),
                  ...Object.keys(a.names ?? {}),
                ])
                .map((x) => x.toLowerCase()),
            );
            let proposed = tableName.trim();
            if (!proposed) {
              let i = 1;
              while (used.has("table" + i)) i++;
              proposed = "Table" + i;
            }
            if (
              !/^[A-Za-z_][A-Za-z0-9_.]{0,254}$/.test(proposed) ||
              /^(?:[rc]|r[0-9]*c[0-9]*|true|false)$/i.test(proposed) ||
              rectangle(proposed) ||
              used.has(proposed.toLowerCase())
            )
              throw Error(
                "Choose a unique table name beginning with a letter or underscore, outside cell addresses",
              );
            setTableName("");
            change({
              tables: [...tables, { ref: r.ref, name: proposed }],
              styles,
            });
          })}
          {(s.tables ?? []).map((t) => (
            <div key={t.name}>
              <small>
                {t.name} · {t.ref}
              </small>
              {button(
                t.totalsRow ? "Remove totals row" : "Add totals row",
                () => change(totalsPatch(s, t, values)),
              )}
              {t.totalsRow && (
                <>
                  <small>
                    Removing totals clears generated calculations and the Total
                    label. Custom entries stay in the sheet.
                  </small>
                  {totalColumns(s, t).map(({ x, header, kind, key }) => (
                    <label key={key}>
                      {header} total
                      <select
                        aria-label={t.name + " " + header + " total"}
                        value={kind}
                        onChange={(e) =>
                          act(() =>
                            change(
                              totalsPatch(s, t, values, {
                                x,
                                kind: e.target.value,
                              }),
                            ),
                          )
                        }
                      >
                        {(kind === "custom" || kind === "label") && (
                          <option disabled value={kind}>
                            {kind === "custom" ? "Custom formula" : "Label"}
                          </option>
                        )}
                        {totalFunctions.map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </>
              )}
              {button("Remove table definition", () =>
                change({ tables: s.tables.filter((a) => a !== t) }),
              )}
            </div>
          ))}
          {button("All borders", () =>
            style(() => ({ border: "1px solid " + colour })),
          )}
          {button("Clear borders", () => style(() => ({ border: "none" })))}
          {button("Copy first cell style", () =>
            style(() => s.styles[r.a] || {}),
          )}
        </>
      )}
      {tool === "Sheets" && (
        <>
          <div className="tabList">
            {data.map(
              (a, i) =>
                !hiddenSheet(a) && (
                  <button
                    key={a.name}
                    className={i === idx ? "chosen" : ""}
                    onClick={() => index(i)}
                  >
                    <FileSpreadsheet />
                    {a.name}
                  </button>
                ),
            )}
          </div>
          {input("New name", name, rename)}
          {button(
            "Rename worksheet",
            () => {
              update(changeStructure(data, idx, "Rename", cell, name));
              rename("");
            },
            "chosen",
          )}
          {button("Duplicate worksheet", () => {
            let i = 2;
            while (
              data.some(
                (a) => a.name.toLowerCase() === ("Copy " + i).toLowerCase(),
              )
            )
              i++;
            append({
              ...structuredClone(s),
              name: "Copy " + i,
              names: {},
              functions: undefined,
              tables: [],
              pivot: undefined,
              query: undefined,
              modelReport: undefined,
            });
          })}
          <div className="row">
            {[-1, 1].map((n) =>
              button(n < 0 ? "Move left" : "Move right", () => {
                if (!data[idx + n]) return;
                const next = [...data];
                next.splice(idx, 1);
                next.splice(idx + n, 0, s);
                update(next);
                index(idx + n);
              }),
            )}
          </div>
          <small>
            Duplicate copies formulas verbatim. References with explicit sheet
            names still point to the original sheets.
          </small>
        </>
      )}
      {tool === "Formulas" && (
        <>
          <Macros {...{ s, values, change, notice }} />
          <GoalSeek {...{ data, idx, cell, change, notice }} />
          {input("Range name", name, rename)}
          {tick("Follow spilled range", followSpill, setFollowSpill)}
          {button("Define name", () => {
            checkRange(r);
            const n = name.trim();
            if (
              !/^[A-Za-z_][A-Za-z_0-9]{0,120}$/.test(n) ||
              !validName(n.toUpperCase()) ||
              functionLookup(data, idx).has(n.toUpperCase()) ||
              data.some((a) =>
                Object.keys(a.names || {}).some(
                  (k) => k.toLowerCase() === n.toLowerCase(),
                ),
              )
            )
              throw Error("Choose a new name such as Costs");
            if (
              followSpill &&
              (r.size !== 1 || !String(s.cells[r.a] ?? "").startsWith("="))
            )
              throw Error(
                "Select the single formula cell at the start of the spilled range.",
              );
            change({
              names: { ...s.names, [n]: followSpill ? r.a + "#" : r.ref },
            });
            setFollowSpill(false);
            rename("");
          })}
          {Object.entries(s.names || {}).map(([n, v]) =>
            button(n + " · " + v + " ×", () => {
              const names = { ...s.names };
              delete names[n];
              change({ names });
            }),
          )}
          <FunctionManager key={s.name} idx={idx} data={data} update={update} />
          <h3>Function browser</h3>
          {input("Search functions", func, fn)}
          <div className="functionList">
            {[...functionLookup(data, idx).keys(), ...formulaNames]
              .filter((f) => f.includes(func.toUpperCase()))
              .slice(0, 50)
              .map((f) =>
                button(f, () =>
                  edit(
                    "=" +
                      f +
                      "(" +
                      ({
                        SEQUENCE: "5,1,1,1",
                        RANDARRAY: "5,2,1,100,TRUE",
                        TEXTJOIN: '", ",TRUE,' + ref,
                        SORT: ref + ",1,1",
                        FILTER: ref + "," + ref + ">0",
                        IF: cell + '>0,"Yes","No"',
                      }[f] ?? ref) +
                      ")",
                  ),
                ),
              )}
          </div>
          <textarea
            aria-label="Formula editor"
            value={formula}
            onChange={(e) => edit(e.target.value)}
          />
          {button("Apply to " + cell, () => write(cell, formula), "chosen")}
          <h3>Formula audit</h3>
          <small>
            {String(s.cells[cell] ?? "Empty cell")} →{" "}
            {String(values[rowNum(cell) - 1]?.[column(cell)] ?? "")}
          </small>
          <small>
            Direct references ·{" "}
            {String(s.cells[cell] || "")
              .match(/\$?[A-Z]{1,3}\$?\d+/gi)
              ?.join(", ") || "None"}
          </small>
          <small>Errors in calculated cells</small>
          {Object.keys(s.cells)
            .filter((k) =>
              String(values[rowNum(k) - 1]?.[column(k)]).startsWith("#"),
            )
            .slice(0, 30)
            .map((k) => (
              <small key={k}>
                {k} · {String(values[rowNum(k) - 1][column(k)])} ·{" "}
                {String(s.cells[k])}
              </small>
            ))}
        </>
      )}
      {tool === "Data" && (
        <button className="chosen" onClick={() => transform(true)}>
          {s.query ? "Edit & refresh query" : "Transform data"}
        </button>
      )}
      {tool === "Data" && (
        <button onClick={() => modelMode(true)}>
          {s.modelReport ? "Edit data model" : "Data model"}
        </button>
      )}
      {model && (
        <Model
          {...{ s, data, idx, index, update, notice }}
          refText={ref}
          close={() => modelMode(false)}
        />
      )}
      {query && (
        <Query
          {...{ data, idx, index, update, s, notice }}
          refText={ref}
          close={() => transform(false)}
        />
      )}
      {tool === "Data" && (
        <>
          {input("Find", opts.find, (v) => patch({ find: v }))}
          {input("Replace with", opts.replacement, (v) =>
            patch({ replacement: v }),
          )}
          {button("Replace", () => {
            const result = cleanRows(s, r, "Replace", opts);
            change(result.patch);
            notice(result.changes + " cells changed");
          })}
          {input("Separator", opts.separator, (v) => patch({ separator: v }))}
          {button("Text to columns", () => {
            const result = cleanRows(s, r, "Split", opts);
            change(result.patch);
            notice(result.changes + " cells split");
          })}
          <h3>Sort & clean</h3>
          {tick("First row is a header", opts.header, (v) =>
            patch({ header: v }),
          )}
          {select("Sort by", opts.sort, columns, (v) => patch({ sort: +v }))}
          {select("Then by", opts.then, [["", "None"], ...columns], (v) =>
            patch({ then: v }),
          )}
          {tick("Descending", opts.desc, (v) => patch({ desc: v }))}
          {["Sort range", "Remove duplicates"].map((a) =>
            button(a, () => {
              const result = cleanRows(s, r, a, opts);
              change(result.patch);
              notice(
                result.changes +
                  " rows " +
                  (a === "Sort range" ? "sorted" : "removed"),
              );
            }),
          )}
          <small>
            Operations affect only the chosen rectangle. Include all related
            columns. Sorting and deduplication require values without formulas.
          </small>
        </>
      )}
      {tool === "Charts" && (
        <>
          <small>
            Include a heading row, category column and up to eight numeric
            columns. Scatter uses numeric X values.
          </small>
          {input("Title", name, rename)}
          <div className="gallery">
            {chartTypes.map((k) =>
              button(k, () => chart(k), k === kind ? "chosen" : ""),
            )}
          </div>
          {button(
            "Add chart",
            () => {
              addChart(s, r, kind, name, change);
              close();
            },
            "chosen",
          )}
          <small>
            These movable charts are stored in Omega projects. Use the worksheet
            chart menu for Excel-linked bar, line and pie charts.
          </small>
        </>
      )}
      {tool === "Business" && (
        <>
          <small>
            Choose a template to add a worksheet. Replace the sample data in
            blue. Green cells contain formulas. Verify rates and rounding before
            issuing documents.
          </small>
          <div className="plans">
            {plans.map((n) => button(n, () => append(business(n, data))))}
          </div>
        </>
      )}
      {tool === "Language" && (
        <>
          {select(
            "Input",
            language,
            scripts.map(([n], i) => [i, n]),
            (v) => {
              setLang(+v);
              change({ locale: scripts[+v][1] });
            },
          )}
          <small>
            Append characters to {cell}. Use the Windows keyboard for longer
            entries.
          </small>
          <div className="glyphs">
            {Array.from(
              letters +
                Array.from({ length: 10 }, (_, i) =>
                  String.fromCodePoint(zero + i),
                ).join(""),
            ).map((v: any, i) => (
              <button
                key={i}
                onClick={() => write(cell, String(s.cells[cell] ?? "") + v)}
              >
                {v}
              </button>
            ))}
          </div>
          {button("Convert digits to " + lang, () => {
            const v = s.cells[cell];
            if (v == null || String(v).startsWith("="))
              throw Error("Choose a value without a formula");
            const digits = String(v).replace(/[0-9০-৯०-९꯰-꯹]/gu, (c) =>
              String.fromCodePoint(
                zero +
                  c.codePointAt(0) -
                  (c <= "9" ? 48 : c <= "९" ? 2406 : c <= "৯" ? 2534 : 44016),
              ),
            );
            write(cell, digits);
          })}
          <small>
            Regional digits are stored as text. Use Latin digits for numeric
            calculations.
          </small>
        </>
      )}
      {tool === "Print" && (
        <>
          {button(
            "Set print area",
            () => {
              checkRange(r, 100000);
              page({ printArea: r.ref });
            },
            "chosen",
          )}
          {button("Clear print area", () => page({ printArea: undefined }))}
          <small>{print.printArea || "Used cells"}</small>
          {select(
            "Paper",
            print.paperSize || 9,
            [
              [9, "A4"],
              [1, "Letter"],
              [8, "A3"],
              [5, "Legal"],
            ],
            (v) => page({ paperSize: +v }),
          )}
          {select(
            "Orientation",
            print.orientation || "portrait",
            [
              ["portrait", "Portrait"],
              ["landscape", "Landscape"],
            ],
            (v) => page({ orientation: v }),
          )}
          {input("Header", s.printHeader || "", (v) =>
            change({ printHeader: v }),
          )}
          {input("Footer", s.printFooter || "", (v) =>
            change({ printFooter: v }),
          )}
          {tick("Repeat first printed row", !!s.repeat, (v) =>
            change({ repeat: v }),
          )}
          {tick("Page numbers", !!s.pageNumbers, (v) =>
            change({ pageNumbers: v }),
          )}
          {tick("Fit to paper width", !!print.fitToPage, (v) =>
            page({ fitToPage: v, fitToWidth: 1, fitToHeight: 0 }),
          )}
          {button("Print preview", () => printPreview(true))}
          {button("Print sheet", () => window.print())}
        </>
      )}
    </aside>
  );
}
