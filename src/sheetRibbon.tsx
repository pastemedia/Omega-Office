import {useEditorKeys} from "./pictureFormat";
import { BASE_FONTS, querySystemFonts } from "./systemFonts";
import {SpellCheck} from "lucide-react";
import {Proofing} from "./proofing";
import { FilterDialog } from "./FilterDialog";
import { applyFilter } from "./worksheetFilter";
import { PictureInsert, ArrangePictures } from "./sheetPictures";
import { SparkTools } from "./sparklines";
import { AuditButtons } from "./sheetAudit";
import { addChart } from "./sheetDesk";
import { functionLookup } from "./workbookFunctions";
import { formulaNames } from "./engine";
import {
  ChartLine,
  ChartScatter,
  ChartArea,
  ChartColumn,
  ChartNoAxesCombined,
  ChartBar,
  ChartSpline,
  ChartNetwork,
} from "lucide-react";
import React, { useState } from "react";
import {
  Clipboard,
  Paintbrush,
  Copy,
  Bold,
  Italic,
  Underline,
  Grid2X2,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Table2,
  BarChart3,
  ArrowDownAZ,
  ArrowUpAZ,
  Search,
  FilterX,
  FileSpreadsheet,
  PanelRight,
  Printer,
  Scan,
  ChevronUp,
  ChevronDown,
  FileDown,
  FolderOpen,
  MessageSquare,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Lock,
  FileChartColumn,
  ZoomIn,
  ZoomOut,
  Database,
  Rows3,
  Columns3,
  FileText,
  FunctionSquare,
  Sigma,
  Calculator,
  FileSearch,
  Sheet,
  LayoutGrid,
  Globe2,
  CheckCheck,
  ListFilter,
  ChartPie,
  Settings2,
  PanelTop,
  Percent,
  IndianRupee,
  WrapText,
  Merge,
  Highlighter,
  SquareMenu,
  ClipboardPaste,
} from "lucide-react";
import { formats, rectangle, intersects } from "./ranges";
import { protectedSheet, protectedBook } from "./sheetProtection";
import { each, keyAt, editing, setChecked } from "./workbookTools";
import { column, rowNum } from "./coordinates";
import "./sheetRibbon.css";

const tabs = [
  "File",
  "Home",
  "Insert",
  "Page Layout",
  "Formulas",
  "Data",
  "Review",
  "View",
  "Help",
];
function Block({ name, children }) {
  return (
    <section role="group" aria-label={name}>
      <div>{children}</div>
      <small>{name}</small>
    </section>
  );
}
export function SheetRibbon(p) {
  const {
    focusMode,
    quiet,
    tool,
    setTool,
    s,
    change,
    data,
    selected: r,
    cell,
    notice,
    find,
    inspect,
    sort,
    search,
    filter,
    go,
    values,
    printPreview,
    zoom,
    magnify,
    view,
    setView,
    idx,
    send,
    openFile,
    box,
  } = p;
  const [proof,proofMode]=useState(false);
  const [tab, select] = useState("Home"),
    [fold, collapse] = useState(false),
    [copied, copy] = useState(null),
    [brush, paint] = useState(null);
  const st = s.styles[cell] || {},
    pr = s.printSettings || {};
  const run = (fn) => () => {
    try {
      fn();
    } catch (e) {
      notice(e.message);
    }
  };
  const action = (I, label, fn, small = false, on = false) => (
    <button
      key={label}
      type="button"
      className={small ? "srSmall" : "srAction"}
      aria-pressed={on}
      title={label}
      aria-label={label}
      onClick={run(fn)}
    >
      <I />
      {!small && <span>{label}</span>}
    </button>
  );
  const pane = (name, target = "") => {
    setTool(name);
    requestAnimationFrame(() => {
      const panel = document.querySelector(".desk");
      if (!panel) return;
      const node = Array.from(
        panel.querySelectorAll("button,h3,summary,label,small"),
      ).find((n) => target && n.textContent.trim().startsWith(target));
      if (node) {
        node.closest("details")?.setAttribute("open", "");
        node.scrollIntoView({ block: "nearest" });
      } else panel.scrollTop = 0;
    });
  };
  function choose(name) {
    select(name);
    collapse(false);
    inspect("");
    if (name === "Data" || name === "Formulas") pane(name);
    else setTool("");
    document.querySelector(".srStrip")?.scrollTo(0, 0);
  }
  function style(patch, num?) {
    const styles = { ...s.styles },
      formats = { ...s.formats };
    each(r, (k) => {
      styles[k] = { ...styles[k], ...patch };
      if (num != null) formats[k] = num;
    });
    change({ styles, formats });
  }
  useEditorKeys(e=>{
    if(!(e.ctrlKey||e.metaKey)||e.altKey||e.shiftKey||!(e.target as HTMLElement).closest(".sheetGrid"))return;
    const options={b:["fontWeight","bold","normal"],i:["fontStyle","italic","normal"],u:["textDecoration","underline","none"]};
    const option=options[e.key.toLowerCase()];
    if(!option)return;
    e.preventDefault();
    const [key,on,off]=option;
    run(()=>style({[key]:st[key]===on?off:on}))();
  });
  function format(num) {
    style({}, num);
  }
  function wrap() {
    const styles = { ...s.styles },
      rowSettings = { ...s.rowSettings };
    const enabled = st.whiteSpace !== "pre-wrap";
    each(r, (k, x, y) => {
      styles[k] = { ...styles[k], whiteSpace: enabled ? "pre-wrap" : "normal" };
      if (enabled) {
        const length = String(values[y]?.[x] ?? "").length;
        const lines = Math.ceil(length / Math.max(1, s.widths?.[x] || 16));
        if (lines > 1)
          rowSettings[y + 1] = {
            ...rowSettings[y + 1],
            height: Math.max(
              rowSettings[y + 1]?.height || 21,
              Math.min(110, lines * 16 + 6),
            ),
          };
      }
    });
    change({ styles, rowSettings });
  }
  function merge() {
    const merges = s.merges || [],
      hits = merges.filter((m) => intersects(rectangle(m), r));
    if (hits.length)
      return change({ merges: merges.filter((m) => !hits.includes(m)) });
    if (r.size < 2 || r.size > 10000) throw Error("Select 2 to 10,000 cells");
    editing(s, r);
    each(r, (k, x, y) => {
      if (
        k !== r.a &&
        ((s.cells[k] ?? "") !== "" ||
          (values[y]?.[x] != null && values[y][x] !== ""))
      )
        throw Error("Move the other values before merging");
    });
    change({
      merges: [...merges, r.ref],
      styles: { ...s.styles, [r.a]: { ...s.styles[r.a], textAlign: "center" } },
    });
  }
  function copyRange() {
    const rows = [];
    each(r, (_, x, y) => {
      if (x === r.x) rows.push([]);
      rows.at(-1).push(values[y]?.[x] ?? "");
    });
    copy(rows);
    navigator.clipboard
      .writeText(rows.map((row) => row.join("\t")).join("\n"))
      .catch(() => notice("Values copied inside Sheets"));
  }
  function paste() {
    if (!copied) return pane("Cells", "Paste Special");
    const dest = rectangle(
      r.a + ":" + keyAt(r.x + copied[0].length - 1, r.y + copied.length - 1),
    );
    if (!dest) throw Error("Paste exceeds the worksheet");
    editing(s, dest);
    const cells = { ...s.cells };
    each(dest, (k, x, y) => {
      if (s.cells[k] == null && values[y]?.[x] != null)
        throw Error("Cannot overwrite a formula result");
      const v = copied[y - r.y][x - r.x];
      if (typeof v === "string" && v.startsWith("=") && s.formats?.[k] !== "@")
        throw Error("Choose Text format before pasting literal formulas");
      setChecked(s, cells, k, v);
    });
    change({ cells });
  }
  function total() {
    let start = r.y,
      finish = r.bottom;
    if (r.size === 1) {
      finish = start - 1;
      while (start > 0 && typeof values[start - 1]?.[r.x] === "number") start--;
      if (finish < start)
        throw Error("Select numbers or a blank cell below numbers");
    } else if (r.x !== r.right) throw Error("Choose one column to total");
    const k = keyAt(r.x, finish + 1);
    if (
      !rectangle(k) ||
      (s.cells[k] != null && s.cells[k] !== "") ||
      (values[finish + 1]?.[r.x] != null && values[finish + 1][r.x] !== "")
    )
      throw Error("AutoSum needs a blank cell below the range");
    p.write(k, "=SUM(" + keyAt(r.x, start) + ":" + keyAt(r.x, finish) + ")");
    go(k);
  }
  const flag = (k, v) => setView({ ...view, [k]: v });
  const tick = (label, k) => (
    <label>
      <input
        type="checkbox"
        checked={!!view[k]}
        onChange={(e) => flag(k, e.target.checked)}
      />
      {label}
    </label>
  );
  const page = (o) => change({ printSettings: { ...pr, ...o } });
  const notes = Object.keys(s.extras || {})
    .filter((k) => s.extras[k]?.note)
    .sort((a, b) => rowNum(a) - rowNum(b) || column(a) - column(b));
  function jump(dir) {
    if (!notes.length) return notice("No cell notes on this sheet");
    const i = notes.indexOf(cell);
    go(
      notes[
        i < 0
          ? dir > 0
            ? 0
            : notes.length - 1
          : (i + dir + notes.length) % notes.length
      ],
    );
    inspect("Note");
  }
  const quick = () => (
    <>
      <select
        aria-label="Sheet zoom"
        value={zoom}
        onChange={(e) => magnify(+e.target.value)}
      >
        {Array.from(new Set([0.7, 0.85, 1, 1.15, 1.25, 1.5, 2, zoom]))
          .sort((a, b) => a - b)
          .map((n) => (
            <option key={n} value={n}>
              {Math.round(n * 100)}%
            </option>
          ))}
      </select>
      <button
        title="Sheet focus mode"
        onClick={() => {
          setTool("");
          quiet(!focusMode);
        }}
      >
        <Scan />
        {focusMode ? "Exit focus" : ""}
      </button>
    </>
  );
  const toggle = (I, name, key, value, other) =>
    action(
      I,
      name,
      () => style({ [key]: st[key] === value ? other : value }),
      true,
      st[key] === value,
    );
  const note = () => inspect("Note"),
    rules = () => inspect("Rules");
  const [filterOpen, openFilter] = useState(false);
  function savedFilter(rules) {
    if (protectedSheet(s)) return notice("Unprotect the sheet first");
    change(applyFilter(s, s.autoFilter, rules, (y, x) => values[y]?.[x]));
  }
  const font = st.fontFamily || "Calibri";
  return (
    <div className="srShell">
      {filterOpen && (
        <FilterDialog
          {...{ s, values, change }}
          selected={r}
          close={() => openFilter(false)}
        />
      )}
      {proof && <Proofing mode="Sheets" data={s} update={change} editable={p.proofEditable} close={()=>proofMode(false)}/>}
      <div className="srTabs">
        {!focusMode && (
          <>
            <nav aria-label="Spreadsheet tabs">
              {tabs.map((t) => (
                <button
                  key={t}
                  aria-pressed={t === tab}
                  onClick={() => choose(t)}
                >
                  {t}
                </button>
              ))}
            </nav>
            <div className="srShortcuts">
              {[
                "Cells",
                "Sheets",
                "Charts",
                "Business",
                "Language",
                "Print",
              ].map((t) => (
                <button
                  key={t}
                  aria-pressed={tool === t}
                  onClick={() => (tool === t ? setTool("") : pane(t))}
                >
                  {t}
                </button>
              ))}
            </div>
          </>
        )}
        {quick()}
        {!focusMode && (
          <button
            title={fold ? "Expand ribbon" : "Collapse ribbon"}
            onClick={() => collapse(!fold)}
          >
            {fold ? <ChevronDown /> : <ChevronUp />}
          </button>
        )}
      </div>
      {!fold && !focusMode && (
        <div className="srStrip" aria-label="Sheet commands">
          {tab === "File" && (
            <>
              <Block name="Workbook">
                {action(FolderOpen, "Open file", openFile)}
                {action(FileDown, "Save XLSX", () => send("xlsx"))}
                {data.some((sheet) => sheet.modelReport) &&
                  action(FileSpreadsheet, "Save with reports", () =>
                    send("xlsx", true),
                  )}
                {action(FileSpreadsheet, "Save project", () => send("omega"))}
              </Block>
              <Block name="Output">
                {action(Printer, "Preview", () => printPreview(true))}
                {action(FileText, "Print settings", () => pane("Print"))}
              </Block>
            </>
          )}
          {tab === "Home" && (
            <>
              <Block name="Clipboard">
                {action(Clipboard, "Paste values", paste)}
                <div className="srStack">
                  {action(Copy, "Copy values", copyRange, true)}
                  {action(
                    ClipboardPaste,
                    "Paste special",
                    () => pane("Cells"),
                    true,
                  )}
                  {action(
                    Paintbrush,
                    "Format Painter",
                    () => {
                      if (!brush) {
                        paint({
                          style: { ...st },
                          format: s.formats?.[cell] || "General",
                        });
                        notice(
                          "Select the destination and click Format Painter again",
                        );
                      } else {
                        style(brush.style, brush.format);
                        paint(null);
                      }
                    },
                    true,
                    !!brush,
                  )}
                </div>
              </Block>
              <Block name="Font">
                <div className="srStack">
                  <div>
                    <select
                      aria-label="Cell font"
                      value={font}
                      onFocus={() => {
                        querySystemFonts().then((list) => {
                          const sel = document.querySelector<HTMLSelectElement>('select[aria-label="Cell font"]');
                          if (!sel) return;
                          const existing = new Set(Array.from(sel.options).map((o) => o.value));
                          for (const name of list) {
                            if (!existing.has(name)) {
                              const opt = document.createElement("option");
                              opt.value = name;
                              opt.textContent = name;
                              sel.appendChild(opt);
                            }
                          }
                        });
                      }}
                      onChange={(e) =>
                        run(() => style({ fontFamily: e.target.value }))()
                      }
                    >
                      {Array.from(new Set([...BASE_FONTS, "Aptos", font])).map(
                        (f: string) => (
                          <option key={f}>{f}</option>
                        ),
                      )}
                    </select>
                    <select
                      aria-label="Cell font size"
                      value={parseFloat(st.fontSize) || 11}
                      onChange={(e) =>
                        run(() => style({ fontSize: e.target.value + "pt" }))()
                      }
                    >
                      {[
                        8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 28, 32, 36,
                        48,
                      ].map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    {toggle(Bold, "Bold", "fontWeight", "bold", "normal")}
                    {toggle(Italic, "Italic", "fontStyle", "italic", "normal")}
                    {toggle(
                      Underline,
                      "Underline",
                      "textDecoration",
                      "underline",
                      "none",
                    )}
                    {toggle(
                      Grid2X2,
                      "Borders",
                      "border",
                      "1px solid #657988",
                      "none",
                    )}
                    <input
                      title="Cell background"
                      type="color"
                      value={st.background || "#ffffff"}
                      onChange={(e) =>
                        run(() => style({ background: e.target.value }))()
                      }
                    />
                    <input
                      title="Cell font color"
                      type="color"
                      value={st.color || "#000000"}
                      onChange={(e) =>
                        run(() => style({ color: e.target.value }))()
                      }
                    />
                  </div>
                </div>
              </Block>
              <Block name="Alignment">
                <div className="srStack">
                  <div>
                    {[AlignLeft, AlignCenter, AlignRight].map((I, i) =>
                      action(
                        I,
                        ["Align left", "Center", "Align right"][i],
                        () =>
                          style({ textAlign: ["left", "center", "right"][i] }),
                        true,
                      ),
                    )}
                  </div>
                  {action(
                    WrapText,
                    "Wrap Text",
                    wrap,
                    false,
                    st.whiteSpace === "pre-wrap",
                  )}
                  {action(Merge, "Merge & Center", merge)}
                </div>
              </Block>
              <Block name="Number">
                <div className="srStack">
                  <select
                    aria-label="Number format"
                    value={s.formats?.[cell] || "General"}
                    onChange={(e) => run(() => format(e.target.value))()}
                  >
                    {formats.map(([v, t]) => (
                      <option key={v} value={v}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <div>
                    {action(
                      IndianRupee,
                      "Rupees",
                      () => format("₹#,##0.00"),
                      true,
                    )}
                    {action(Percent, "Percent", () => format("0.00%"), true)}
                    {action(
                      Calculator,
                      "Thousands separator",
                      () => format("#,##0.00"),
                      true,
                    )}
                  </div>
                </div>
              </Block>
              <Block name="Styles">
                {action(Highlighter, "Rules", rules)}
                {action(Table2, "Format as Table", () =>
                  pane("Cells", "Format as Excel table"),
                )}
                {action(SquareMenu, "Format range", () => inspect("Format"))}
              </Block>
              <Block name="Cells">
                {action(Rows3, "Rows & columns", () =>
                  pane("Cells", "Rows & columns"),
                )}
                {action(MessageSquare, "Cell note", note)}
              </Block>
              <Block name="Editing">
                {action(Sigma, "AutoSum", total)}
                <div className="srStack">
                  {action(
                    ArrowDownAZ,
                    "Sort ascending, keep header",
                    () => sort(1),
                    true,
                  )}
                  {action(
                    ArrowUpAZ,
                    "Sort descending, keep header",
                    () => sort(-1),
                    true,
                  )}
                </div>
                <div className="srStack">
                  <input
                    placeholder="Filter rows"
                    value={filter}
                    onChange={(e) => search(e.target.value)}
                  />
                  {action(Search, "Find & Select", () => find("find"))}
                </div>
                {action(BarChart3, "Dashboard", () => inspect("Dashboard"))}
              </Block>
            </>
          )}
          {tab === "Insert" && (
            <>
              <Block name="Tables">
                {action(Table2, "Create table", () =>
                  pane("Cells", "Format as Excel table"),
                )}
                {action(Sheet, "Worksheets", () => pane("Sheets"))}
              </Block>
              <Block name="Illustrations">
                <PictureInsert p={p} action={action} />
              </Block>
              <Block name="Insert chart from selection">
                {[
                  [ChartColumn, "Column"],
                  [ChartBar, "Bar"],
                  [ChartLine, "Line"],
                  [ChartArea, "Area"],
                  [ChartPie, "Pie"],
                  [ChartScatter, "Scatter"],
                  [ChartNoAxesCombined, "Combo"],
                  [ChartNetwork, "Radar"],
                ].map(([I, k]) =>
                  action(I, "Insert " + k, () => addChart(s, r, k, "", change)),
                )}
              </Block>
              <Block name="Charts">
                {action(BarChart3, "Chart gallery", () => pane("Charts"))}
                {action(ChartPie, "Dashboard", () => inspect("Dashboard"))}
                <select
                  title="Chart type"
                  value={s.chart || ""}
                  onChange={(e) => change({ chart: e.target.value })}
                >
                  <option value="">No chart</option>
                  {["Bar", "Line", "Pie"].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </Block>
              <Block name="Sparklines">
                <SparkTools p={p} action={action} />
              </Block>
              <Block name="Text">
                {action(MessageSquare, "Cell note", note)}
                {action(FileText, "Header & Footer", () =>
                  pane("Print", "Header"),
                )}
              </Block>
            </>
          )}
          {tab === "Page Layout" && (
            <>
              <Block name="Page setup">
                {action(Settings2, "Page settings", () => pane("Print"))}
                <div className="srStack">
                  <select
                    aria-label="Paper size"
                    value={pr.paperSize || 9}
                    onChange={(e) => page({ paperSize: +e.target.value })}
                  >
                    <option value={9}>A4</option>
                    <option value={1}>Letter</option>
                    <option value={8}>A3</option>
                    <option value={5}>Legal</option>
                  </select>
                  <select
                    aria-label="Page orientation"
                    value={pr.orientation || "portrait"}
                    onChange={(e) => page({ orientation: e.target.value })}
                  >
                    <option value="portrait">Portrait</option>
                    <option value="landscape">Landscape</option>
                  </select>
                </div>
                {action(LayoutGrid, "Print area", () => {
                  if (r.size > 100000)
                    throw Error("Select up to 100,000 cells");
                  page({ printArea: r.ref });
                })}
                {action(Printer, "Preview", () => printPreview(true))}
              </Block>
              <Block name="Scale to fit">
                <div className="srStack">
                  <label>
                    <input
                      type="checkbox"
                      checked={!!pr.fitToPage}
                      onChange={(e) =>
                        page({
                          fitToPage: e.target.checked,
                          fitToWidth: 1,
                          fitToHeight: 0,
                        })
                      }
                    />
                    Fit to width
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={!!s.repeat}
                      onChange={(e) => change({ repeat: e.target.checked })}
                    />
                    Repeat top row
                  </label>
                </div>
              </Block>
              <Block name="Margins">
                <select
                  aria-label="Page margins"
                  value={pr.margins?.left ?? ""}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    page({
                      margins: {
                        top: n,
                        bottom: n,
                        left: n,
                        right: n,
                        header: Math.min(n, 0.3),
                        footer: Math.min(n, 0.3),
                      },
                    });
                  }}
                >
                  <option value="" disabled>
                    Margins
                  </option>
                  <option value="0.25">Narrow · ¼ in</option>
                  <option value="0.5">Normal · ½ in</option>
                  <option value="1">Wide · 1 in</option>
                </select>
              </Block>
              <Block name="Print options">
                <div className="srStack">
                  <label>
                    <input
                      type="checkbox"
                      checked={!!pr.showGridLines}
                      onChange={(e) =>
                        page({ showGridLines: e.target.checked })
                      }
                    />
                    Print gridlines
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={!!pr.showRowColHeaders}
                      onChange={(e) =>
                        page({ showRowColHeaders: e.target.checked })
                      }
                    />
                    Print headings
                  </label>
                </div>
              </Block>
              <Block name="Arrange">
                <ArrangePictures key={idx} p={p} action={action} />
              </Block>
              <Block name="Sheet options">
                {tick("Gridlines", "grid")}
                {tick("Headings", "headings")}
              </Block>
            </>
          )}
          {tab === "Formulas" && (
            <>
              <Block name="Function library">
                {action(FunctionSquare, "Insert function", () =>
                  pane("Formulas", "Function browser"),
                )}
                {action(Sigma, "AutoSum", total)}
              </Block>
              <Block name="Common functions">
                {Object.entries({
                  Financial: [
                    "PMT",
                    "PV",
                    "FV",
                    "NPV",
                    "IRR",
                    "XIRR",
                    "VDB",
                    "AMORLINC",
                    "RATE",
                    "DISC",
                    "INTRATE",
                    "PRICEDISC",
                    "PRICEMAT",
                    "YIELDMAT",
                    "RECEIVED",
                    "YIELDDISC",
                    "ACCRINT",
                    "ACCRINTM",
                    "ODDFPRICE",
                    "ODDFYIELD",
                    "ODDLPRICE",
                    "ODDLYIELD",
                    "PRICE",
                    "YIELD",
                    "DURATION",
                    "MDURATION",
                    "COUPDAYBS",
                    "COUPDAYS",
                    "COUPDAYSNC",
                    "COUPNCD",
                    "COUPPCD",
                    "COUPNUM",
                  ],
                  Logical: [
                    "LET",
                    "LAMBDA",
                    "ISOMITTED",
                    "MAP",
                    "BYROW",
                    "BYCOL",
                    "REDUCE",
                    "SCAN",
                    "MAKEARRAY",
                    "IF",
                    "IFS",
                    "IFERROR",
                    "AND",
                    "OR",
                    "NOT",
                  ],
                  Text: [
                    "ASC",
                    "DBCS",
                    "JIS",
                    "TEXT",
                    "TEXTJOIN",
                    "VALUE",
                    "NUMBERVALUE",
                    "TEXTBEFORE",
                    "TEXTAFTER",
                    "TEXTSPLIT",
                    "DOLLAR",
                    "FIXED",
                    "LEFT",
                    "RIGHT",
                    "LEN",
                    "TRIM",
                    "CONCAT",
                  ],
                  "Date & time": [
                    "DATE",
                    "YEAR",
                    "MONTH",
                    "DAY",
                    "TODAY",
                    "NOW",
                  ],
                  Lookup: [
                    "GETPIVOTDATA",
                    "XLOOKUP",
                    "LOOKUP",
                    "INDIRECT",
                    "VLOOKUP",
                    "INDEX",
                    "MATCH",
                    "FILTER",
                    "TRIMRANGE",
                    "GROUPBY",
                    "PIVOTBY",
                    "SORT",
                  ],
                  Information: [
                    "N",
                    "TYPE",
                    "ERROR.TYPE",
                    "ISERROR",
                    "ISNA",
                    "ISNUMBER",
                    "ISTEXT",
                  ],
                  Math: [
                    "RANDARRAY",
                    "SEQUENCE",
                    "ERF.PRECISE",
                    "ERFC.PRECISE",
                    "AGGREGATE",
                    "SUBTOTAL",
                    "CONVERT",
                    "GESTEP",
                    "MODE.SNGL",
                    "MODE.MULT",
                    "PROB",
                    "PERMUT",
                    "PERMUTATIONA",
                    "BINOM.DIST",
                    "BINOM.DIST.RANGE",
                    "SUM",
                    "SUMIF",
                    "ROUND",
                    "ABS",
                    "SQRT",
                    "PRODUCT",
                  ],
                }).map(([category, list]) => (
                  <label className="srCategory" key={category}>
                    <FunctionSquare />
                    {category}
                    <select
                      aria-label={category + " functions"}
                      value=""
                      onChange={(e) => p.startFunction(e.target.value)}
                    >
                      <option value="" disabled>
                        Choose
                      </option>
                      {list
                        .filter((f) => formulaNames.includes(f))
                        .map((f) => (
                          <option key={f}>{f}</option>
                        ))}
                    </select>
                  </label>
                ))}
              </Block>
              <Block name="Defined names">
                {action(Table2, "Create from selection", () => {
                  if (r.size > 20000 || r.y === r.bottom)
                    throw Error("Select headings and data up to 20,000 cells");
                  const names = { ...s.names },
                    existing = new Set(
                      data.flatMap((a) =>
                        Object.keys(a.names || {}).map((k) => k.toLowerCase()),
                      ),
                    );
                  for (const fn of functionLookup(data, idx).keys())
                    existing.add(fn.toLowerCase());
                  for (let i = r.x; i <= r.right; i++) {
                    const header = String(values[r.y]?.[i] ?? "")
                      .trim()
                      .replace(/\s+/g, "_");
                    if (
                      !/^[a-z_][a-z0-9_]{0,120}$/i.test(header) ||
                      /^(?:[a-z]{1,3}\d+|true|false|r|c)$/i.test(header) ||
                      existing.has(header.toLowerCase())
                    )
                      throw Error(
                        "Use unique headings starting with letters, without punctuation or cell addresses",
                      );
                    existing.add(header.toLowerCase());
                    names[header] =
                      keyAt(i, r.y + 1) + ":" + keyAt(i, r.bottom);
                  }
                  change({ names });
                })}

                {action(FunctionSquare, "Workbook functions", () =>
                  pane("Formulas", "Function name"),
                )}
                {action(FileText, "Name manager", () =>
                  pane("Formulas", "Range name"),
                )}
              </Block>
              <Block name="Formula auditing">
                <AuditButtons
                  {...{ action, audit: p.audit, setAudit: p.setAudit }}
                />
                {action(FileSearch, "Formula audit tools", () =>
                  pane("Formulas", "Formula audit"),
                )}
                {tick("Show formulas", "formulas")}
              </Block>
            </>
          )}
          {tab === "Data" && (
            <>
              <Block name="Get & transform">
                {action(Database, "Queries", () => pane("Data"))}
              </Block>
              <Block name="Sort & filter">
                {action(ArrowDownAZ, "Sort ascending", () => sort(1))}
                {action(ArrowUpAZ, "Sort descending", () => sort(-1))}
                <input
                  placeholder="Filter rows"
                  value={filter}
                  onChange={(e) => search(e.target.value)}
                />
                {action(FilterX, "Clear filter", () => search(""))}
              </Block>
              <Block name="Worksheet filter">
                {action(
                  ListFilter,
                  "Column filter",
                  () => {
                    if (protectedSheet(s))
                      return notice("Unprotect the sheet first");
                    search("");
                    openFilter(true);
                  },
                  false,
                  !!s.filterRules?.length,
                )}
                {!!s.filterRules?.length && (
                  <>
                    {action(CheckCheck, "Reapply", () =>
                      savedFilter(s.filterRules),
                    )}
                    {action(FilterX, "Clear saved filters", () =>
                      savedFilter([]),
                    )}
                  </>
                )}
              </Block>
              <Block name="Data tools">
                {action(Columns3, "Split columns", () =>
                  pane("Data", "Text to columns"),
                )}
                {action(ListFilter, "Clean data", () =>
                  pane("Data", "Sort & clean"),
                )}
                {action(CheckCheck, "Data validation", rules)}
              </Block>
              <Block name="Forecast">
                {action(Calculator, "What-if analysis", () =>
                  pane("Formulas", "Goal Seek"),
                )}
              </Block>
            </>
          )}
          {tab === "Review" && (
            <>
              <Block name="Workbook">
                {action(SpellCheck, "Spelling", () => proofMode(true))}
                {action(
                  FileChartColumn,
                  "Statistics",
                  () =>
                    p.setAudit(p.audit === "Statistics" ? "" : "Statistics"),
                  false,
                  p.audit === "Statistics",
                )}
                {action(
                  Scan,
                  "Check accessibility",
                  () =>
                    p.setAudit(
                      p.audit === "Accessibility" ? "" : "Accessibility",
                    ),
                  false,
                  p.audit === "Accessibility",
                )}
                {action(Globe2, "Language tools", () => pane("Language"))}
              </Block>
              <Block name="Notes">
                {action(MessageSquare, "New note", note)}
                {action(
                  PanelRight,
                  "Show all notes",
                  () => p.setAudit(p.audit === "Notes" ? "" : "Notes"),
                  false,
                  p.audit === "Notes",
                )}
                {action(ChevronLeft, "Previous note", () => jump(-1))}
                {action(ChevronRight, "Next note", () => jump(1))}
                {action(Trash2, "Delete note", () => {
                  const extras = { ...s.extras };
                  extras[cell] = { ...extras[cell] };
                  delete extras[cell].note;
                  change({ extras });
                  inspect("");
                })}
              </Block>
              <Block name="Protect">
                {action(
                  Lock,
                  protectedSheet(s) ? "Unprotect sheet" : "Protect sheet",
                  () => p.protection(),
                  false,
                  protectedSheet(s),
                )}
                {action(
                  Lock,
                  protectedBook(data)
                    ? "Unprotect workbook"
                    : "Protect workbook",
                  () => p.protection(true),
                  false,
                  protectedBook(data),
                )}
                {action(
                  Sheet,
                  "Allow edit ranges",
                  () => {
                    if (protectedSheet(s))
                      return notice("Unprotect the sheet first");
                    const editable = { ...s.editable };
                    let remove = true;
                    each(r, (k) => {
                      if (!editable[k]) remove = false;
                    });
                    each(r, (k) => {
                      if (remove) delete editable[k];
                      else editable[k] = true;
                    });
                    change({ editable });
                    notice(
                      r.ref +
                        (remove ? " will be locked" : " will stay editable") +
                        " during sheet protection",
                    );
                  },
                  false,
                  !!s.editable?.[cell],
                )}

                {action(Lock, "Range locks", () =>
                  pane("Cells", "Fill & protect"),
                )}
              </Block>
            </>
          )}
          {tab === "View" && (
            <>
              <Block name="Workbook views">
                {action(Sheet, "Normal", () => {
                  setView({
                    ...view,
                    grid: true,
                    headings: true,
                    bar: true,
                    formulas: false,
                  });
                  magnify(1);
                })}
                {action(Printer, "Print layout", () => printPreview(true))}
              </Block>
              <Block name="Show">
                <div className="srStack">
                  {tick("Gridlines", "grid")}
                  {tick("Formula bar", "bar")}
                  {tick("Headings", "headings")}
                </div>
              </Block>
              <Block name="Zoom">
                {action(ZoomOut, "Zoom out", () =>
                  magnify(Math.max(0.5, zoom - 0.1)),
                )}
                {action(Search, "100%", () => magnify(1))}
                {action(Scan, "Zoom to selection", p.fitSelection)}
                {action(ZoomIn, "Zoom in", () =>
                  magnify(Math.min(2, zoom + 0.1)),
                )}
              </Block>
              <Block name="Rows">
                {action(Sheet, "Hide selected rows", () => {
                  if (protectedSheet(s))
                    return notice("Unprotect the sheet first");
                  if (r.bottom - r.y >= 20000)
                    return notice("Select up to 20,000 rows");
                  const rowSettings = { ...s.rowSettings };
                  for (let n = r.y + 1; n <= r.bottom + 1; n++)
                    rowSettings[n] = { ...rowSettings[n], hidden: true };
                  change({ rowSettings });
                })}
                {action(Sheet, "Unhide all rows", () => {
                  if (protectedSheet(s))
                    return notice("Unprotect the sheet first");
                  const rowSettings = { ...s.rowSettings };
                  for (const n of Object.keys(rowSettings))
                    if (rowSettings[n].hidden)
                      rowSettings[n] = { ...rowSettings[n], hidden: false };
                  change({ rowSettings });
                })}
              </Block>
              <Block name="Window">
                {action(PanelTop, "Freeze panes", () =>
                  pane("Cells", "Freeze above and left"),
                )}
                {action(Sheet, "Hide sheet", () => p.visibility(idx, "hidden"))}
                {data.some((a) => a.state === "hidden") && (
                  <select
                    aria-label="Unhide sheet"
                    value=""
                    onChange={(e) => p.visibility(+e.target.value, "visible")}
                  >
                    <option disabled value="">
                      Unhide sheet
                    </option>
                    {data.map(
                      (a, i) =>
                        a.state === "hidden" && (
                          <option value={i} key={i}>
                            {a.name}
                          </option>
                        ),
                    )}
                  </select>
                )}
                {action(PanelRight, "Switch sheet", () => pane("Sheets"))}
                {action(Columns3, "Last column", () =>
                  go("XFD" + rowNum(cell)),
                )}
              </Block>
              <Block name="Macros">
                {action(SquareMenu, "Macro tools", () =>
                  pane("Formulas", "VBA worksheet macros"),
                )}
              </Block>
            </>
          )}
          {tab === "Help" && (
            <>
              <Block name="Keyboard shortcuts">
                <p>
                  Ctrl+F　Find　　Ctrl+H　Replace　　Ctrl+D　Fill down
                  <br />
                  Shift + arrows　Extend selection　　Enter　Confirm formula
                </p>
              </Block>
              <Block name="Selection">
                <p>
                  {r.ref} · {r.size.toLocaleString()} cells
                  <br />
                  Type a cell or range in the address box and press Enter.
                </p>
              </Block>
            </>
          )}
        </div>
      )}
    </div>
  );
}
