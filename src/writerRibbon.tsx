import { BASE_FONTS, querySystemFonts } from "./systemFonts";
import {Proofing} from "./proofing";
import { ReadingTools } from "./reading";
import { NewDiagram } from "./drawingTools";
import { Illustrations } from "./illustrations";
import { Arrange } from "./pictureLayout";
import { NoteManager } from "./noteManager";
import { WriterExtras } from "./writerExtras";
import React, { useState, useRef } from "react";
import {
  Clipboard,
  Copy,
  Scissors,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Superscript,
  Subscript,
  Highlighter,
  RemoveFormatting,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  IndentIncrease,
  IndentDecrease,
  Link2,
  Table,
  Search,
  TextSelect,
  FilePlus2,
  ImagePlus,
  Shapes,
  Bookmark,
  MessageSquare,
  FileText,
  Hash,
  CalendarDays,
  Radical,
  Palette,
  Paintbrush,
  BookOpen,
  Columns2,
  File,
  LayoutTemplate,
  WrapText,
  Rows3,
  ListTree,
  Footprints,
  Tags,
  Mail,
  Users,
  SpellCheck,
  Accessibility,
  Languages,
  MessagesSquare,
  History,
  Focus,
  Ruler,
  PanelRight,
  ZoomIn,
  ZoomOut,
  Maximize,
  FolderOpen,
  Download,
  Printer,
  ChevronUp,
  ChevronDown,
  Keyboard,
  Info,
  BookMarked,
  Heading,
  BetweenHorizontalStart,
  FileDown,
  Check,
  Type,
} from "lucide-react";
import { Writing } from "./writing";
import { scripts } from "./review";
import { dataURL } from "./model";
import "./writerRibbon.css";
const tabs = [
  "File",
  "Home",
  "Insert",
  "Design",
  "Layout",
  "References",
  "Mailings",
  "Review",
  "View",
  "Help",
];
function Group({ name, children }) {
  return (
    <div className="wrGroup" role="group" aria-label={name}>
      <div>{children}</div>
      <small>{name}</small>
    </div>
  );
}
export function WriterRibbon(props) {
  const {
    el,
    cmd,
    range,
    notice,
    data,
    update,
    focus,
    setFocus,
    ruler,
    setRuler,
    zoom,
    setZoom,
    panel,
    toggle,
    advanced,
    advancedMode,
    review,
    reviewMode,
    bookMode,
    width,
    send,
    openFile,
    show,
    Pick,
  } = props;
  const [proof,proofMode]=useState(false);
  const [tab, select] = useState("Home"),
    [fold, collapse] = useState(false),
    [mode, set] = useState("");
  const strip = useRef<HTMLDivElement>(null);
  const patch = (values) => update({ ...data, ...values });
  const tool = (name) => set(mode === name ? "" : name);
  const inspect = (type = "", target = "") => {
    toggle(true);
    reviewMode(type === "Review");
    advancedMode(!!type && type !== "Review");
    if (type && type !== "Review") show(type);
    requestAnimationFrame(() => {
      const aside = el.current
        ?.closest(".writerStudio")
        ?.querySelector("aside.panel");
      if (!aside) return;
      const node =
        target &&
        Array.from<HTMLElement>(
          aside.querySelectorAll("summary,h3,input,textarea,select"),
        ).find((n) =>
          [
            n.getAttribute("aria-label"),
            n.getAttribute("placeholder"),
            n.textContent,
          ].some((t) => t?.startsWith(target)),
        );
      if (!node) {
        aside.scrollTop = 0;
        return;
      }
      for (let p = node.parentElement; p && p !== aside; p = p.parentElement)
        if (p instanceof HTMLDetailsElement) p.open = true;
      if (
        target === "Picture selection" &&
        node.parentElement instanceof HTMLDetailsElement
      ) {
        node.parentElement.open = false;
        node.click();
      }
      node.scrollIntoView({ block: "nearest" });
      node.focus({ preventScroll: true });
    });
  };
  function changeTab(name) {
    if (name === "Review") {
      if (review && panel && tab === "Review") {
        reviewMode(false);
        name = "Home";
      } else inspect("Review");
    }
    if (name === "Mailings") inspect("Mail merge");
    select(name);
    collapse(false);
    if (strip.current) strip.current.scrollLeft = 0;
  }
  const button = (Icon, label, run, small = false, active = false) => (
    <button
      type="button"
      key={label}
      className={small ? "wrMini" : "wrAction"}
      title={label}
      aria-label={label}
      data-active={active}
      onMouseDown={(e) => e.preventDefault()}
      onClick={run}
    >
      <Icon />
      {!small && <span>{label}</span>}
    </button>
  );
  const icon = (I, label, key, value?) =>
    button(I, label, () => cmd(key, value), true);
  const table = () =>
    cmd(
      "insertHTML",
      '<table border="1" width="100%">' +
        "<tr><td>Cell</td><td>Cell</td><td>Cell</td></tr>".repeat(3) +
        "</table><p><br></p>",
    );
  const pageBreak = () => cmd("insertHTML", '<hr data-break="1"><p><br></p>');
  const actions = (name, items) => (
    <Group name={name}>
      {items.map(([I, title, fn, on]) => button(I, title, fn, false, on))}
    </Group>
  );
  const pageTools = () => inspect("Pagination");
  const style = (tag, label) => (
    <button
      key={tag}
      className={"wrStyle wr" + tag}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => cmd("formatBlock", tag)}
    >
      {label}
    </button>
  );
  const refTools = () => inspect("References", "Bookmark name");
  const contents = () => patch({ toc: !data.toc });
  const fit = () =>
    setZoom(
      Math.min(
        1.8,
        Math.max(0.5, (el.current.parentElement.clientWidth - 60) / width),
      ),
    );
  return (
    <div className={"tools writerTools wr" + (focus ? " quiet" : "")}>
      {proof && <Proofing mode="Writer" data={data} update={update} close={()=>proofMode(false)}/>}
      <div className="wrNav">
        <nav aria-label="Writer ribbon">
          {tabs.map((t) => (
            <button
              key={t}
              aria-pressed={tab === t}
              onClick={() => changeTab(t)}
            >
              {t}
            </button>
          ))}
        </nav>
        <div className="wrQuick">
          <button
            onClick={() => tool("Table tools")}
            data-active={mode === "Table tools"}
          >
            <Table />
            Table tools
          </button>
          <button
            data-active={advanced && panel}
            onClick={() => {
              if (advanced && panel) advancedMode(false);
              else inspect("References");
            }}
          >
            <LayoutTemplate />
            Word tools
          </button>
          <button onClick={() => bookMode(true)}>
            <BookOpen />
            Book layout
          </button>
          {button(PanelRight, "Inspector", () => toggle(!panel), true, panel)}
          {button(
            fold ? ChevronDown : ChevronUp,
            fold ? "Expand ribbon" : "Collapse ribbon",
            () => collapse(!fold),
            true,
          )}
        </div>
      </div>
      {!fold && (
        <div className="wrStrip" ref={strip}>
          {tab === "Home" && (
            <>
              <Group name="Clipboard">
                {button(Clipboard, "Paste", async () => {
                  try {
                    if (window.office?.writerPaste)
                      return cmd("writerPaste", "Keep");
                    const text = await navigator.clipboard.readText();
                    if (text) cmd("insertText", text);
                  } catch {
                    notice("Use Ctrl+V to paste from the clipboard");
                  }
                })}
                <div className="wrStack">
                  {window.office?.writerPaste && (
                    <select
                      aria-label="Paste options"
                      style={{ width: 64 }}
                      value=""
                      onChange={(e) => cmd("writerPaste", e.target.value)}
                    >
                      <option disabled value="">
                        Paste…
                      </option>
                      <option value="Keep">Keep formatting</option>
                      <option value="Merge">Merge formatting</option>
                      <option value="Text">Text only</option>
                    </select>
                  )}
                  {icon(Scissors, "Cut", "cut")}
                  {icon(Copy, "Copy", "copy")}
                </div>
              </Group>
              <Group name="Font">
                <div className="wrStack">
                  <div>
                    <select
                      aria-label="Font family"
                      onFocus={() => {
                        querySystemFonts().then((list) => {
                          const sel = document.querySelector<HTMLSelectElement>('select[aria-label="Font family"]');
                          if (!sel) return;
                          const existing = new Set(Array.from(sel.options).map((o) => o.value));
                          for (const name of list) {
                            if (!existing.has(name)) {
                              const opt = document.createElement("option");
                              opt.value = name;
                              opt.textContent = name;
                              opt.style.fontFamily = name;
                              sel.appendChild(opt);
                            }
                          }
                        });
                      }}
                      onChange={(e) => cmd("fontName", e.target.value)}
                    >
                      {Array.from(
                        new Set([
                          ...BASE_FONTS,
                          "Tinos",
                          "Arimo",
                          ...scripts,
                        ]),
                      ).map((v) => (
                        <option key={v} style={{ fontFamily: v }}>
                          {v}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Selection size in pixels"
                      defaultValue="3"
                      onChange={(e) => cmd("fontSize", e.target.value)}
                    >
                      {[10, 13, 16, 18, 24, 32, 48].map((v, i) => (
                        <option value={i + 1} key={v}>
                          {v} px
                        </option>
                      ))}
                    </select>
                    {icon(RemoveFormatting, "Clear formatting", "removeFormat")}
                  </div>
                  <div>
                    {icon(Bold, "Bold", "bold")}
                    {icon(Italic, "Italic", "italic")}
                    {icon(Underline, "Underline", "underline")}
                    {icon(Strikethrough, "Strikethrough", "strikeThrough")}
                    {icon(Subscript, "Subscript", "subscript")}
                    {icon(Superscript, "Superscript", "superscript")}
                    {icon(Highlighter, "Highlight", "hiliteColor", "#ffed8c")}
                    <label className="wrInk" title="Font color">
                      <Type />
                      <input
                        type="color"
                        aria-label="Font color"
                        defaultValue="#dc3434"
                        onChange={(e) => cmd("foreColor", e.target.value)}
                      />
                    </label>
                  </div>
                </div>
              </Group>
              <Group name="Paragraph">
                <div className="wrStack">
                  <div>
                    {icon(List, "Bullets", "insertUnorderedList")}
                    {icon(ListOrdered, "Numbered list", "insertOrderedList")}
                    {icon(IndentDecrease, "Decrease indent", "outdent")}
                    {icon(IndentIncrease, "Increase indent", "indent")}
                    {button(
                      Rows3,
                      "Paragraph settings",
                      () => inspect("Paragraphs"),
                      true,
                    )}
                  </div>
                  <div>
                    {icon(AlignLeft, "Align left", "justifyLeft")}
                    {icon(AlignCenter, "Center", "justifyCenter")}
                    {icon(AlignRight, "Align right", "justifyRight")}
                    {icon(AlignJustify, "Justify", "justifyFull")}
                    {button(Link2, "Link", () => tool("Link"), true)}
                  </div>
                </div>
              </Group>
              <Group name="Styles">
                {style("p", "Normal")}
                {style("h1", "Heading 1")}
                {style("h2", "Heading 2")}
                {style("blockquote", "Quote")}
                <select
                  aria-label="Text style"
                  value=""
                  onChange={(e) => cmd("formatBlock", e.target.value)}
                >
                  <option value="" disabled>
                    More
                  </option>
                  {["p", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote"].map(
                    (v, i) => (
                      <option key={v} value={v}>
                        {i === 0
                          ? "Paragraph"
                          : i === 7
                            ? "Quote"
                            : "Heading " + i}
                      </option>
                    ),
                  )}
                </select>
              </Group>
              <Group name="Editing">
                <div className="wrStack">
                  <button title="Find" onClick={() => tool("Find")}>
                    <Search />
                    Find &amp; replace
                  </button>
                  <button onClick={() => cmd("selectAll")}>
                    <TextSelect />
                    Select all
                  </button>
                </div>
                {button(Table, "Insert table", table)}
              </Group>
            </>
          )}
          {tab === "File" && (
            <>
              {actions("Document", [
                [FolderOpen, "Open file", openFile],
                [Download, "Save project", () => send("omega")],
                [Printer, "Print pages", () => window.print()],
              ])}
              {actions(
                "Export a copy",
                ["docx", "pdf", "odt", "rtf", "epub", "txt"].map((ext) => [
                  FileDown,
                  ext.toUpperCase() + " file",
                  () => send(ext),
                ]),
              )}
            </>
          )}
          {tab === "Insert" && (
            <>
              {actions("Pages", [
                [FilePlus2, "Page break", pageBreak],
                [
                  Columns2,
                  "Column break",
                  () =>
                    cmd(
                      "insertHTML",
                      '<hr data-column-break="1" title="Column break"><p><br></p>',
                    ),
                ],
                [
                  File,
                  "Blank page",
                  () =>
                    cmd(
                      "insertHTML",
                      '<hr data-break="1"><p><br></p><hr data-break="1"><p><br></p>',
                    ),
                ],
              ])}
              {actions("Tables", [
                [Table, "Insert table", table],
                [Rows3, "Table options", () => tool("Table tools")],
              ])}
              <Group name="Illustrations">
                <Pick
                  onFiles={async ([f]) => cmd("insertImage", await dataURL(f))}
                >
                  <ImagePlus />
                  Pictures
                </Pick>
                <NewDiagram {...{ cmd, notice }} />
                <Illustrations {...{ button, cmd, notice }} />
                {button(Shapes, "Graphics", () => inspect("", "Graphics"))}
              </Group>
              {actions("Links", [
                [Link2, "Link", () => tool("Link")],
                [Bookmark, "Bookmark", refTools],
              ])}
              {actions("Comments", [
                [
                  MessageSquare,
                  "Comment",
                  () => inspect("Review", "Comments ("),
                ],
              ])}
              {actions("Header & footer", [
                [FileText, "Header", () => inspect("", "Header")],
                [BetweenHorizontalStart, "Footer", () => inspect("", "Footer")],
                [Hash, "Page number", pageTools],
              ])}
              {actions("Text & symbols", [
                [
                  CalendarDays,
                  "Date & time",
                  () => cmd("insertText", new Date().toLocaleString()),
                ],
                [Radical, "Equation", () => inspect("Equations")],
              ])}
            </>
          )}
          {tab === "Design" && (
            <>
              {actions("Themes", [
                [Palette, "Themes", () => inspect("", "Document theme")],
                [
                  Paintbrush,
                  "Manage styles",
                  () => inspect("", "Linked styles"),
                ],
              ])}
              <Group name="Document formatting">
                {[
                  ["Classic", "Georgia", 1.5],
                  ["Modern", "Arial", 1.35],
                  ["Editorial", "Times New Roman", 1.6],
                  ["Compact", "Calibri", 1.15],
                  ["Manuscript", "Courier New", 2],
                ].map(([name, font, spacing]: any) => (
                  <button
                    className="wrSample"
                    key={name}
                    style={{ fontFamily: font }}
                    onClick={() => patch({ font, spacing })}
                  >
                    <b>{name}</b>
                    <span>Aa Bb Cc</span>
                    <i />
                  </button>
                ))}
              </Group>
              {actions("Typography", [
                [Type, "Body font", () => inspect("", "Page & typography")],
                [Rows3, "Spacing", () => inspect("Paragraphs")],
              ])}
            </>
          )}
          {tab === "Layout" && (
            <>
              {actions("Page setup", [
                [
                  LayoutTemplate,
                  "Margins",
                  () => inspect("", "Individual margins"),
                ],
                [
                  File,
                  "Orientation",
                  () => patch({ landscape: !data.landscape }),
                  data.landscape,
                ],
                [
                  FileText,
                  data.paper === "Letter" ? "Letter" : "A4",
                  () =>
                    patch({ paper: data.paper === "Letter" ? "A4" : "Letter" }),
                ],
                [
                  Columns2,
                  "Columns",
                  () => {
                    patch({
                      columnTracks: undefined,
                      columns: ((data.columns || 1) % 3) + 1,
                    });
                    inspect("", "Page & typography");
                  },
                ],
                [FilePlus2, "Page break", pageBreak],
                [
                  Columns2,
                  "Column break",
                  () =>
                    cmd(
                      "insertHTML",
                      '<hr data-column-break="1" title="Column break"><p><br></p>',
                    ),
                ],
                [
                  WrapText,
                  "Hyphenation",
                  () => patch({ hyphens: !data.hyphens }),
                  data.hyphens,
                ],
              ])}
              <Group name="Paragraph">
                <div className="wrStack">
                  <label>
                    Line spacing{" "}
                    <select
                      aria-label="Ribbon spacing"
                      value={data.spacing ?? 1.55}
                      onChange={(e) => patch({ spacing: +e.target.value })}
                    >
                      {Array.from(
                        new Set([1, 1.15, 1.5, 2, data.spacing ?? 1.55]),
                      )
                        .sort()
                        .map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                    </select>
                  </label>
                  <button onClick={() => inspect("Paragraphs")}>
                    <Rows3 />
                    Indents &amp; spacing
                  </button>
                </div>
              </Group>
              <Arrange {...props} inspect={inspect} button={button} />
              {actions("Document", [
                [BookMarked, "Sections", () => inspect("Sections")],
                [Hash, "Pagination", pageTools],
                [BookOpen, "Page preview", () => bookMode(true)],
              ])}
            </>
          )}
          {tab === "References" && (
            <>
              {actions("Contents", [
                [ListTree, "Table of contents", contents, data.toc],
                [Heading, "Outline pane", () => inspect("Review", "Outline")],
              ])}
              {actions("Notes", [
                [
                  Footprints,
                  "Footnote",
                  () => inspect("Review", "Footnote or source"),
                ],
              ])}
              <NoteManager {...props} button={button} />
              {actions("References", [
                [Bookmark, "Bookmarks", refTools],
                [Link2, "Cross-reference", refTools],
                [Tags, "Caption", () => inspect("References", "Caption text")],
              ])}
            </>
          )}
          {tab === "Mailings" && (
            <>
              {actions("Mail merge", [
                [Mail, "Start merge", () => inspect("Mail merge")],
                [
                  Users,
                  "Select recipients",
                  () => inspect("Mail merge", "Recipients"),
                ],
              ])}
              <p>
                Choose a CSV or XLSX list in the panel, then insert fields and
                preview each letter.
              </p>
            </>
          )}
          {tab === "Review" && (
            <>
              {actions("Proofing", [
                [
                  SpellCheck,
                  "Spelling",
                  () => proofMode(true),
                ],
                [BookMarked, "Grammar check", () => inspect("Grammar")],
                [
                  Accessibility,
                  "Accessibility check",
                  () => inspect("Accessibility"),
                ],
                [Languages, "Language", () => inspect("", "Language & input")],
              ])}
              {actions("Comments", [
                [
                  MessagesSquare,
                  "Show comments",
                  () => inspect("Review", "Comments ("),
                ],
              ])}
              {actions("Tracking", [
                [History, "Review changes", () => inspect("Review")],
                [FileText, "Word revisions", () => inspect("Revisions")],
              ])}
            </>
          )}
          {tab === "View" && (
            <>
              {actions("Views", [
                [BookOpen, "Print layout", () => bookMode(true)],
                [Focus, "Focus writing", () => setFocus(true)],
              ])}
              {actions("Show", [
                [Ruler, "Ruler", () => setRuler(!ruler), ruler],
                [PanelRight, "Side panel", () => toggle(!panel), panel],
                [ListTree, "Navigation", () => inspect("Review", "Outline")],
              ])}
              {actions("Zoom", [
                [ZoomOut, "Smaller", () => setZoom(Math.max(0.5, zoom - 0.1))],
                [Search, "100% size", () => setZoom(1)],
                [ZoomIn, "Larger", () => setZoom(Math.min(1.8, zoom + 0.1))],
                [Maximize, "Page width", fit],
              ])}
            </>
          )}
          {tab === "Help" && (
            <>
              <Group name="Keyboard shortcuts">
                <Keyboard />
                <p>
                  Ctrl+B · Bold　 Ctrl+I · Italic　 Ctrl+U · Underline
                  <br />
                  Ctrl+F · Find　 Ctrl+H · Replace　 Esc · Exit focus
                </p>
              </Group>
              <Group name="Omega Writer">
                <Info />
                <p>
                  Changes save locally. Use File to export a Word document or
                  PDF.
                  <br />
                  Select Book layout to check pagination before printing.
                </p>
              </Group>
            </>
          )}
          <ReadingTools {...props} tab={tab} button={button} />
          <WriterExtras {...props} tab={tab} button={button} />
        </div>
      )}
      <Writing {...props} mode={mode} set={set} />
    </div>
  );
}
