import {PictureTools,readPhoto,usePhotoDrop,useEditorKeys} from "./pictureFormat";
import { ContextMenu, ContextState } from "./contextMenu";
import { IndianKeyboard } from "./indianIme";
import { LivePageOverlay } from "./writerPages";
import { FormulaDebugger, SheetProBar, detectFlashFillValue } from "./sheetPro";
import {
  SlideThemesStrip,
  AnimationTimeline,
  AlignDistributePanel,
  applyAlignment,
  applyThemeToDeck,
  computeSnapGuides,
} from "./slidePro";
import "./slidePro.css";
import {morph} from "./morph";
import {advanced} from "./advancedTransitions";
import {playAdvanced} from "./slideMotion";
import { cssString, printNumber, firstIncrement } from "./folio";
import { tableEdit } from "./tableEdits";
import { slideSize, resizeSlide } from "./slideSize";
import {
  together,
  selectionRange,
  editMember,
  groupAdjacent,
  ungroup,
} from "./slideGroups";
import { SlideDimensions } from "./slideDimensions";
import { ColumnWidths } from "./columnWidths";
import { columnLayout } from "./writerColumns";
import { soundData } from "./transitionSound";
import { schedule, followCue } from "./animationSchedule";
import { entrances } from "./entrances";
import { revealTiles, optionFor, transitionStyle } from "./transitions";
import { CellPictures } from "./sheetPictures";
import { AuditPane } from "./sheetAudit";
import { Sparkline } from "./sparklines";
import { SideView } from "./reading";
import { place } from "./pictureLayout";
import { numberNotes } from "./noteManager";
import { LineGutter } from "./lineGutter";
import { pageArt } from "./pageArt";
import {
  columnRoom,
  usePrintSections,
  pageInsets,
  mirrorRule,
} from "./pagination";
import { Diagram, Timing, animateItem, AnimationPane } from "./diagram";
import { WorkbookFind } from "./checks";
import { Search as FindCells } from "lucide-react";
import { functionLookup } from "./workbookFunctions";
import { editedCells, calculator, formulaNames } from "./engine";
import { region, extend, each, editing, keyAt } from "./workbookTools";
import { SheetRibbon } from "./sheetRibbon";
import { Desk } from "./sheetDesk";
import { Visual } from "./visuals";
import { Paper } from "./sheetPrint";
import { WordTools } from "./wordTools";
import { Stats, Studio, Rail, Rulers } from "./studio";
import { rectangle, inside, FormatRange, parseCell } from "./ranges";
import { WriterRibbon } from "./writerRibbon";
import { decoration } from "./model";
import { importClip } from "./clips";
import { recalc } from "./writerPlus";
import { Book } from "./book";
import { Review, scripts, fallbacks, manuscript, notes } from "./review";
import {
  letter,
  prefix,
  column as colNum,
  rowNum,
  sheetColumns,
  COLUMNS,
} from "./coordinates";
import { flushSync } from "react-dom";
import { MAX, InputCell, Inspector, paint, accepts } from "./rules";
import { Range, series, Chart } from "./charts";
import { Analysis, display } from "./analysis";
import React, {
  useEffect,
  useLayoutEffect,
  useState,
  useRef,
  useMemo,
} from "react";
import {
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
  List,
  Table,
  ImagePlus,
  Plus,
  PanelRight,
  Play,
  Trash2,
  Copy,
  Type,
  Square,
  ArrowDownAZ,
  ArrowUpAZ,
  X,
} from "lucide-react";
import { dataURL, slide, sheet, textBox, bitmap, clean } from "./model";
import { grid, calculate, addr } from "./files";
export function Pick({
  children,
  accept = "image/png,image/jpeg,image/webp",
  onFiles,
  multiple = false,
}) {
  return (
    <label className="pick">
      {children}
      <input
        type="file"
        accept={accept}
        multiple={multiple}
        onChange={async (e) => {
          let f = Array.from(e.target.files!);
          e.target.value = "";
          if (f.length) await onFiles(f);
        }}
      />
    </label>
  );
}
export function Writer({
  data,
  update,
  name,
  notice,
  send,
  openFile,
  docs = [],
}) {
  const [mode, show] = useState("References");
  const [view, setView] = useState("Print"),
    [grid, setGrid] = useState(false),
    [marks, setMarks] = useState(false),
    [split, setSplit] = useState(false);
  const [zoom, setZoom] = useState(1),
    [focus, setFocus] = useState(false),
    [ruler, setRuler] = useState(true);
  useEffect(() => {
    const escape = (e) => {
      if (e.key === "Escape") setFocus(false);
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, []);
  const [advanced, advancedMode] = useState(false);
  const [review, reviewMode] = useState(false),
    [book, bookMode] = useState(false);
  const deferredHtml = React.useDeferredValue(data.html);
  const content = useMemo(
    () => manuscript({ ...data, html: deferredHtml }),
    [deferredHtml, data.toc],
  );
  const annotations = useMemo(() => notes(content), [content]);

  const dimensions = data.paper === "Letter" ? [816, 1056] : [794, 1123];
  const [width, height] = data.landscape ? dimensions.reverse() : dimensions;
  const inset = pageInsets(data);
  const layout: any = {
    width,
    minHeight: height,
    ...columnLayout(data),
    fontFamily: (data.font ?? "Arial") + "," + fallbacks,
    fontSize: data.points ? data.points + "pt" : "12pt",
    lineHeight: data.spacing ?? 1.55,
    padding: inset,
    hyphens: data.hyphens ? "auto" : "manual",
    widows: data.widows ? 2 : 1,
    orphans: data.widows ? 2 : 1,
    letterSpacing: (data.tracking ?? 0) + "px",
  };
  const [picture, choose] = useState<HTMLImageElement | null>(null);
  function wrap(side) {
    if (!picture || !el.current.contains(picture)) return;
    if (side === "none") {
      place(picture, "left", "square");
      delete picture.dataset.flow;
      delete picture.dataset.align;
    } else
      place(
        picture,
        side,
        picture.dataset.flow === "tight" ? "tight" : "square",
      );
    picture.style.cssFloat = side;
    picture.style.width = side === "none" ? "100%" : "43%";
    picture.style.margin =
      side === "none"
        ? "0"
        : side === "left"
          ? "6px 16px 6px 0"
          : "6px 0 6px 16px";
    sync();
  }
  const el = useRef<HTMLDivElement>(null),
    [panel, toggle] = useState(true),
    [pages, count] = useState(1),
    range = useRef<Range>(null);
  usePrintSections(el, data, book);
  useLayoutEffect(() => {
    if (el.current!.innerHTML !== data.html) el.current!.innerHTML = data.html;
    const measure = () => {
      if (el.current)
        count(Math.max(1, Math.ceil(el.current.scrollHeight / height)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el.current);
    return () => observer.disconnect();
  }, [data, height]);
  function sync() {
    recalc(el.current);
    numberNotes(el.current);
    update({ ...data, html: el.current!.innerHTML });
  }
  const [bar, setBar] = useState(null);
  function remember() {
    setBar(null);
    let s = getSelection();
    if (s?.rangeCount && el.current!.contains(s.anchorNode))
      range.current = s.getRangeAt(0).cloneRange();
  }
  const pasteMode = useRef("");
  function cmd(key, value?) {
    el.current!.focus();
    if (range.current && el.current!.contains(range.current.startContainer)) {
      let s = getSelection()!;
      s.removeAllRanges();
      s.addRange(range.current);
    }
    if (key === "writerPaste") {
      pasteMode.current = value;
      window.office.writerPaste().finally(() =>
        setTimeout(() => {
          pasteMode.current = "";
        }, 500),
      );
      return;
    }
    document.execCommand(key, false, value);
    remember();
  }
  const movingPicture=useRef<{img:HTMLImageElement,x:number,y:number,ghost?:HTMLImageElement,dropLine?:HTMLDivElement,dropCaret?:HTMLDivElement}>(null);
  function stopPictureMove(){
    movingPicture.current?.img?.classList.remove("pfDragOrigin");
    movingPicture.current?.ghost?.remove();
    movingPicture.current?.dropLine?.remove();
    movingPicture.current?.dropCaret?.remove();
    movingPicture.current=null;
    document.body.classList.remove("pfMoving");
  }
  useEffect(()=>stopPictureMove,[]);
  function insertion(point?) {
    const root=el.current;
    let r:Range|null=null;
    if(point){
      if(typeof (document as any).caretRangeFromPoint==="function"){
        r=(document as any).caretRangeFromPoint(point.x,point.y);
      }else if(typeof (document as any).caretPositionFromPoint==="function"){
        const pos=(document as any).caretPositionFromPoint(point.x,point.y);
        if(pos){r=document.createRange();r.setStart(pos.offsetNode,pos.offset);r.collapse(true);}
      }
    }else{
      r=range.current?.cloneRange()||null;
    }
    if(r&&root.contains(r.startContainer)){r.collapse(true);return r}
    const end=document.createRange();end.selectNodeContents(root);end.collapse(false);return end;
  }
  const photoPicker=usePhotoDrop(async(files,point)=>{
    if(view==="Read"||book)return notice("Switch to Print view to insert pictures.");
    const r=insertion(point),root=el.current;
    const photos=await Promise.all(files.map(readPhoto));
    if(!root.isConnected||!root.contains(r.startContainer))return;
    for(const photo of photos){
      const img=new Image();img.src=photo.src;img.alt=photo.alt;
      img.style.width=Math.min(100,100*photo.w/570)+"%";
      r.insertNode(img);r.setStartAfter(img);r.collapse(true);choose(img);
    }
    range.current=r;sync();
  },notice);
  useEditorKeys(e=>{
    if(view==="Read"||book||!el.current?.contains(e.target as Node))return;
    const alignment={l:"justifyLeft",e:"justifyCenter",r:"justifyRight",j:"justifyFull"}[e.key.toLowerCase()];
    if(e.ctrlKey&&!e.altKey&&!e.shiftKey&&alignment){
      e.preventDefault();remember();cmd(alignment);
    }
    if(e.ctrlKey&&e.key==="Enter"){
      e.preventDefault();remember();cmd("insertHTML",'<hr data-break="1"><p><br></p>');
    }
    if(e.ctrlKey&&e.shiftKey&&e.code==="KeyL"){
      e.preventDefault();setIndicOpen(v=>!v);
    }
  });
  const [ctxMenu, setCtxMenu] = useState<ContextState | null>(null);
  const [indicOpen, setIndicOpen] = useState(false);
  useLayoutEffect(()=>{if(picture&&!el.current?.contains(picture))choose(null)},[data,picture]);
  return (
    <>
      {photoPicker}
      <ContextMenu menu={ctxMenu} close={() => setCtxMenu(null)} />
      <IndianKeyboard
        open={indicOpen && !book && view !== "Read"}
        close={() => setIndicOpen(false)}
        insert={(text, font) => {
          remember();
          el.current?.focus();
          if (range.current && el.current?.contains(range.current.startContainer)) {
            const sel = getSelection();
            sel?.removeAllRanges();
            sel?.addRange(range.current);
          }
          cmd("insertHTML", `<span style="font-family:'${font}',sans-serif">${text.replace(/&/g,"&amp;").replace(/</g,"&lt;")}</span>`);
        }}
      />
      {picture&&!book&&view!=="Read"&&<PictureTools src={picture.src} target={()=>picture}
        dismiss={()=>choose(null)} remove={()=>{picture.remove();choose(null);sync()}}
        resize={factor=>{
          const pct=picture.style.width.endsWith("%")?parseFloat(picture.style.width):100*picture.offsetWidth/(570/(data.columns||1));
          picture.style.width=Math.min(100,Math.max(1,pct*factor))+"%";
          picture.style.height="auto";picture.removeAttribute("height");sync();
        }}
        apply={src=>{picture.src=src;picture.style.height="auto";picture.removeAttribute("height");delete picture.dataset.drawing;sync()}}/>}
      {book && (
        <Book
          {...{ data, update, name, notice }}
          close={() => bookMode(false)}
        />
      )}
      <WriterRibbon
        {...{
          el,
          range,
          cmd,
          sync,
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
          picture,
          choose,
          view,
          setView,
          grid,
          setGrid,
          marks,
          setMarks,
          split,
          setSplit,
          name,
          width,
          send,
          openFile,
          mode,
          show,
          Pick,
        }}
      />
      {data.warnings?.length > 0 && !focus && (
        <div className="warnings">
          {data.warnings.join(" ")}{" "}
          <button onClick={() => update({ ...data, warnings: [] })}>
            Dismiss
          </button>
        </div>
      )}
      <div className="studio writerStudio">
        {!focus && <Rail {...{ pages, data, layout, height, el, zoom }} />}
        {!book && (
          <style>
            {"@media print{@page {size:" +
              (data.paper === "Letter" ? "Letter" : "A4") +
              (data.landscape ? " landscape" : "") +
              ";margin:" +
              inset +
              '; @top-left {content:"' +
              cssString(data.header) +
              '"} @bottom-left {content:"' +
              cssString(data.footer) +
              '"} @bottom-right {content:' +
              printNumber(data) +
              "}}" +
              firstIncrement(data) +
              mirrorRule(data) +
              (data.evenAndOddHeaders
                ? '@page :left{@top-left{content:"' +
                  cssString(data.evenHeader) +
                  '"}@bottom-left{content:"' +
                  cssString(data.evenFooter) +
                  '"}@bottom-right{content:' +
                  printNumber(data, "page", data.pageFormat, true) +
                  "}}"
                : "") +
              (data.titlePage
                ? '@page :first{@top-left{content:"' +
                  cssString(data.firstHeader) +
                  '"}@bottom-left{content:"' +
                  cssString(data.firstFooter) +
                  '"}@bottom-right{content:' +
                  printNumber({numbers:data.firstNumbers,pageCount:data.firstPageCount,pageFormat:data.pageFormat}) +
                  '}}'
                : "") +
              " .page{width:auto!important;min-height:0!important}}"}
          </style>
        )}
        {bar && !focus && (
          <div
            className="floatTools"
            style={bar}
            onMouseDown={(e) => e.preventDefault()}
          >
            {[Bold, Italic, Underline].map((Icon, i) => (
              <button
                key={i}
                title={
                  ["Bold selection", "Italic selection", "Underline selection"][
                    i
                  ]
                }
                onClick={() => cmd(["bold", "italic", "underline"][i])}
              >
                <Icon />
              </button>
            ))}
            <button
              onClick={() => {
                setBar(null);
                advancedMode(false);
                reviewMode(true);
                toggle(true);
              }}
            >
              Review
            </button>
            <button title="Dismiss formatting" onClick={() => setBar(null)}>
              <X />
            </button>
          </div>
        )}
        <div
          className="stage manuscriptStage"
          onScroll={() => setBar(null)}
          onMouseDown={() => setBar(null)}
        >
          {data.lineNumbers && view === "Print" && !focus && (
            <LineGutter el={el} html={data.html} zoom={zoom} />
          )}
          {ruler && !focus && view === "Print" && (
            <Rulers {...{ width, height, zoom }} />
          )}
          {data.toc && (
            <div
              className="pageextras"
              dangerouslySetInnerHTML={{
                __html:
                  content.querySelector("[data-contents]")?.innerHTML ?? "",
              }}
            />
          )}
          <div style={{ position: "relative", margin: "0 auto", width: "fit-content" }}>
          <div
            className={[
              "page",
              "wr" + view,
              grid ? "wrGrid" : "",
              marks ? "wrMarks" : "",
            ].join(" ")}
            lang={data.lang || "en"}
            data-heading={data.header || ""}
            data-footer={data.footer || ""}
            onClick={(e) => {
              if (!(e.target instanceof HTMLImageElement)) choose(null);
              else {
                advancedMode(false);
                reviewMode(false);
                choose(e.target);
                toggle(true);
              }
            }}
            contentEditable={view !== "Read"}
            suppressContentEditableWarning
            onPaste={(e) => {
              e.preventDefault();
              const mode = pasteMode.current;
              pasteMode.current = "";
              let h =
                mode === "Text" ? "" : e.clipboardData.getData("text/html");
              if (h && mode === "Merge") {
                const t = document.createElement("template");
                t.innerHTML = clean(h);
                t.content.querySelectorAll("*").forEach((n) => {
                  for (const a of [
                    "class",
                    "style",
                    "face",
                    "color",
                    "size",
                    "bgcolor",
                  ])
                    n.removeAttribute(a);
                });
                h = t.innerHTML;
              }
              if (
                !h &&
                mode !== "Text" &&
                e.clipboardData.files[0]?.type.startsWith("image/")
              ) {
                dataURL(e.clipboardData.files[0]).then((src) =>
                  cmd("insertImage", src),
                );
                return;
              }
              cmd(
                h ? "insertHTML" : "insertText",
                h ? clean(h) : e.clipboardData.getData("text/plain"),
              );
            }}
            onContextMenu={e=>{
              if(view==="Read"||book)return;
              const target=e.target as HTMLElement;
              const img=target instanceof HTMLImageElement?target:null;
              if(img){
                e.preventDefault();
                choose(img);
                setCtxMenu({x:e.clientX,y:e.clientY,items:[
                  {label:"Picture Format…",shortcut:"Ctrl+Alt+F",run:()=>{choose(img);setTimeout(()=>window.dispatchEvent(new KeyboardEvent("keydown",{ctrlKey:true,altKey:true,code:"KeyF",key:"f"})),0)}},
                  {separator:true},
                  {label:"Rotate right 90°",run:()=>{img.dataset.rotation=String(((Number(img.dataset.rotation)||0)+90)%360);img.style.rotate=(Number(img.dataset.rotation)||0)+"deg";sync()}},
                  {label:"Flip horizontally",run:()=>{img.dataset.flipH=img.dataset.flipH==="1"?"0":"1";img.style.scale=(img.dataset.flipH==="1"?"-1":"1")+" "+(img.dataset.flipV==="1"?"-1":"1");sync()}},
                  {separator:true},
                  {label:"Align left",run:()=>{place(img,"left",img.dataset.flow||"square");sync()}},
                  {label:"Center",run:()=>{place(img,"center",img.dataset.flow||"top");sync()}},
                  {label:"Align right",run:()=>{place(img,"right",img.dataset.flow||"square");sync()}},
                  {separator:true},
                  {label:"Delete picture",danger:true,run:()=>{img.remove();choose(null);sync()}},
                ]});
                return;
              }
              remember();
              e.preventDefault();
              const sel=getSelection();
              const hasSelection=!!sel&&!sel.isCollapsed&&sel.toString().length>0;
              const link=target.closest?.("a[href]") as HTMLAnchorElement|null;
              const cell=target.closest?.("td,th") as HTMLTableCellElement|null;
              const table=cell?.closest("table") as HTMLTableElement|null;
              const items:ContextState["items"]=[];
              if(link){
                const href=link.getAttribute("href")||"";
                items.push(
                  {label:"Open link",run:()=>{if(/^https?:/i.test(href))window.open(href,"_blank","noopener,noreferrer")}},
                  {label:"Copy link address",run:()=>{navigator.clipboard?.writeText?.(href).catch(()=>{});notice("Link copied")}},
                  {label:"Remove link",danger:true,run:()=>{const text=document.createTextNode(link.textContent||href);link.replaceWith(text);sync()}},
                  {separator:true},
                );
              }
              if(cell&&table){
                const row=cell.parentElement as HTMLTableRowElement;
                const colIdx=cell.cellIndex;
                items.push(
                  {label:"Insert row above",run:()=>{const nr=table.insertRow(row.rowIndex);for(let i=0;i<row.cells.length;i++)nr.insertCell(i).innerHTML="<br>";sync()}},
                  {label:"Insert row below",run:()=>{const nr=table.insertRow(row.rowIndex+1);for(let i=0;i<row.cells.length;i++)nr.insertCell(i).innerHTML="<br>";sync()}},
                  {label:"Insert column left",run:()=>{for(const r of Array.from(table.rows))r.insertCell(Math.min(colIdx,r.cells.length)).innerHTML="<br>";sync()}},
                  {label:"Insert column right",run:()=>{for(const r of Array.from(table.rows))r.insertCell(Math.min(colIdx+1,r.cells.length)).innerHTML="<br>";sync()}},
                  {label:"Delete row",danger:true,run:()=>{if(table.rows.length>1)table.deleteRow(row.rowIndex);else table.remove();sync()}},
                  {label:"Delete column",danger:true,run:()=>{for(const r of Array.from(table.rows)){if(r.cells.length>1&&colIdx<r.cells.length)r.deleteCell(colIdx);}if(!table.rows[0]?.cells.length)table.remove();sync()}},
                  {label:"Delete table",danger:true,run:()=>{table.remove();sync()}},
                  {separator:true},
                );
              }
              items.push(
                {label:"Cut",shortcut:"Ctrl+X",disabled:!hasSelection,run:()=>cmd("cut")},
                {label:"Copy",shortcut:"Ctrl+C",disabled:!hasSelection,run:()=>cmd("copy")},
                {label:"Paste",shortcut:"Ctrl+V",run:()=>navigator.clipboard?.readText?.().then(t=>t&&cmd("insertText",t)).catch(()=>notice("Use Ctrl+V to paste"))},
                {separator:true},
                ...(hasSelection
                  ?[
                      {label:"Bold",shortcut:"Ctrl+B",run:()=>cmd("bold")},
                      {label:"Italic",shortcut:"Ctrl+I",run:()=>cmd("italic")},
                      {label:"Underline",shortcut:"Ctrl+U",run:()=>cmd("underline")},
                      {label:"Clear formatting",run:()=>cmd("removeFormat")},
                      {separator:true as const},
                    ]
                  :[]),
                {label:"Insert picture…",shortcut:"Ctrl+Alt+I",run:()=>window.dispatchEvent(new KeyboardEvent("keydown",{ctrlKey:true,altKey:true,code:"KeyI",key:"i"}))},
                {label:"Insert table",run:()=>cmd("insertHTML",'<table border="1" width="100%">'+"<tr><td>Cell</td><td>Cell</td><td>Cell</td></tr>".repeat(3)+"</table><p><br></p>")},
                {label:"Insert page break",shortcut:"Ctrl+Enter",run:()=>cmd("insertHTML",'<hr data-break="1"><p><br></p>')},
                {label:"Indian keyboard…",shortcut:"Ctrl+Shift+L",run:()=>setIndicOpen(true)},
              );
              setCtxMenu({x:e.clientX,y:e.clientY,items});
            }}
            onPointerDown={e=>{
              if(view==="Read"||e.button!==0||!(e.target instanceof HTMLImageElement))return;
              e.preventDefault();
              e.target.setPointerCapture(e.pointerId);
              movingPicture.current={img:e.target,x:e.clientX,y:e.clientY};
            }}
            onPointerMove={e=>{
              const d=movingPicture.current;
              if(!d||!e.buttons)return;
              if(!d.ghost){
                if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<4)return;
                d.img.classList.add("pfDragOrigin");
                const ghost=d.ghost=new Image();
                ghost.src=d.img.src;ghost.className="pfGhost";ghost.alt="";
                document.body.append(ghost);
                const line=d.dropLine=document.createElement("div");
                line.className="pfDropLine";
                line.style.display="none";
                document.body.append(line);
                const caret=d.dropCaret=document.createElement("div");
                caret.className="pfDropCaret";
                caret.style.display="none";
                document.body.append(caret);
                document.body.classList.add("pfMoving");
              }
              d.ghost.style.left=e.clientX+16+"px";
              d.ghost.style.top=e.clientY+16+"px";
              const stage=el.current?.closest(".manuscriptStage") as HTMLElement|null;
              if(stage){
                const sb=stage.getBoundingClientRect();
                if(e.clientY<sb.top+48)stage.scrollTop-=14;
                else if(e.clientY>sb.bottom-48)stage.scrollTop+=14;
              }
              const hit=document.elementFromPoint(e.clientX,e.clientY);
              if(el.current?.contains(hit)){
                const r=insertion({x:e.clientX,y:e.clientY});
                const rect=r.getBoundingClientRect();
                if(rect&&rect.height>0&&rect.width<4&&d.dropCaret&&d.dropLine){
                  d.dropLine.style.display="none";
                  d.dropCaret.style.display="block";
                  d.dropCaret.style.left=rect.left-1+"px";
                  d.dropCaret.style.top=rect.top+"px";
                  d.dropCaret.style.height=Math.max(18,rect.height)+"px";
                }else if(d.dropLine&&d.dropCaret){
                  d.dropCaret.style.display="none";
                  const target=(hit as HTMLElement)?.closest("p,h1,h2,h3,h4,li,td,div.page");
                  const br=(target||el.current).getBoundingClientRect();
                  const isPage=target===el.current;
                  const top=isPage?e.clientY:br.top+(e.clientY-br.top>br.height/2?br.height:0);
                  d.dropLine.style.display="block";
                  d.dropLine.style.left=br.left+"px";
                  d.dropLine.style.top=top+"px";
                  d.dropLine.style.width=Math.max(40,br.width)+"px";
                }
              }else{
                if(d.dropLine)d.dropLine.style.display="none";
                if(d.dropCaret)d.dropCaret.style.display="none";
              }
            }}
            onPointerUp={e=>{
              const drag=movingPicture.current;
              if(!drag)return;
              try{
                if(drag.ghost&&el.current.contains(document.elementFromPoint(e.clientX,e.clientY))){
                  const r=insertion({x:e.clientX,y:e.clientY});
                  if(!drag.img.contains(r.startContainer)){
                    r.insertNode(drag.img);
                    r.setStartAfter(drag.img);r.collapse(true);
                    range.current=r;choose(drag.img);sync();
                  }
                }
              }finally{stopPictureMove()}
            }}
            onLostPointerCapture={stopPictureMove}
            onPointerCancel={stopPictureMove}
            onDragStart={e=>{if(e.target instanceof HTMLImageElement)e.preventDefault()}}
            onDrop={e=>e.preventDefault()}
            ref={el}
            onKeyUp={remember}
            onMouseUp={() => {
              remember();
              const selection = getSelection();
              if (!selection.isCollapsed && selection.rangeCount) {
                const rect = selection.getRangeAt(0).getBoundingClientRect();
                setBar({
                  left: Math.max(8, Math.min(innerWidth - 210, rect.left)),
                  top: rect.top > 52 ? rect.top - 46 : rect.bottom + 8,
                });
              }
            }}
            onInput={sync}
            style={{ ...layout, ...pageArt(data), zoom }}
            spellCheck
          />
          {view === "Print" && (
            <div style={{ position: "absolute", inset: 0, pointerEvents: "none", zoom }}>
              <LivePageOverlay
                pages={pages}
                pageHeight={height}
                header={data.header}
                footer={data.footer}
                numbered={!!data.numbers}
                margin={Math.round((data.margins?.top ?? 18) * 2.5)}
              />
            </div>
          )}
          </div>
          {!!annotations.children.length && (
            <div
              className="pageextras"
              dangerouslySetInnerHTML={{ __html: annotations.innerHTML }}
            />
          )}
        </div>
        {split && !focus && <SideView {...{ docs, data, el }} />}
        {!focus && panel && review && (
          <Review {...{ data, update, el, cmd, notice, range }} />
        )}
        {!focus && panel && advanced && (
          <WordTools
            mode={mode}
            show={show}
            {...{ el, data, update, cmd, range, sync, notice, name }}
            close={() => advancedMode(false)}
          />
        )}
        {!focus && panel && !review && !advanced && (
          <aside className="panel">
            <Studio
              {...{
                data,
                update,
                el,
                range,
                cmd,
                sync,
                notice,
                picture,
                choose,
              }}
            />
            <h3>Page & typography</h3>
            <label>
              Columns
              <select
                value={data.columns ?? 1}
                onChange={(e) =>
                  update({
                    ...data,
                    columnTracks: undefined,
                    columns: +e.target.value,
                  })
                }
              >
                {[1, 2, 3].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            {data.columns > 1 && (
              <>
                <ColumnWidths
                  value={data.columnTracks}
                  count={data.columns}
                  gap={data.columnGapTwips}
                  available={columnRoom(data)}
                  change={(columnTracks) => update({ ...data, columnTracks })}
                  prefix=""
                />
                {!data.columnTracks && (
                  <label>
                    Column gap (pt)
                    <input
                      type="number"
                      min={0}
                      max={720}
                      step={0.05}
                      value={(data.columnGapTwips ?? 390) / 20}
                      onChange={(e) =>
                        update({
                          ...data,
                          columnGapTwips: Math.round(
                            Math.min(720, Math.max(0, +e.target.value)) * 20,
                          ),
                        })
                      }
                    />
                  </label>
                )}
                <label>
                  Line between columns
                  <input
                    type="checkbox"
                    checked={!!data.columnSeparator}
                    onChange={(e) =>
                      update({ ...data, columnSeparator: e.target.checked })
                    }
                  />
                </label>
              </>
            )}
            <input
              aria-label="Header"
              placeholder="Header"
              value={data.header ?? ""}
              onChange={(e) => update({ ...data, header: e.target.value })}
            />
            <input
              aria-label="Footer"
              placeholder="Footer"
              value={data.footer ?? ""}
              onChange={(e) => update({ ...data, footer: e.target.value })}
            />
            {picture && (
              <>
                <b>Wrap selected image</b>
                <div className="row">
                  {["left", "none", "right"].map((v) => (
                    <button key={v} onClick={() => wrap(v)}>
                      {v}
                    </button>
                  ))}
                </div>
              </>
            )}
            <label>
              Paper
              <select
                value={data.paper ?? "A4"}
                onChange={(e) => update({ ...data, paper: e.target.value })}
              >
                <option>A4</option>
                <option>Letter</option>
              </select>
            </label>
            <label>
              Orientation
              <select
                value={data.landscape ? "Landscape" : "Portrait"}
                onChange={(e) =>
                  update({ ...data, landscape: e.target.value === "Landscape" })
                }
              >
                <option>Portrait</option>
                <option>Landscape</option>
              </select>
            </label>
            <label>
              Body font
              <select
                value={data.font ?? "Arial"}
                onChange={(e) => update({ ...data, font: e.target.value })}
              >
                {[
                  "Arial",
                  "Georgia",
                  "Tinos",
                  "Arimo",
                  "Calibri",
                  "Times New Roman",
                  "Cambria",
                  "Verdana",
                  ...scripts,
                ].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            {["points", "spacing", "tracking"].map((k, i) => (
              <label key={k}>
                {["Body size (pt)", "Line spacing", "Tracking (px)"][i]}
                <input
                  type="number"
                  step={[1, 0.05, 0.1][i]}
                  min={[6, 1, -1][i]}
                  max={[72, 3, 6][i]}
                  value={data[k] ?? [12, 1.55, 0][i]}
                  onChange={(e) => update({ ...data, [k]: +e.target.value })}
                />
              </label>
            ))}
            <label>
              Page numbers
              <input
                type="checkbox"
                checked={!!data.numbers}
                onChange={(e) => update({ ...data, numbers: e.target.checked })}
              />
            </label>
            <h3>Selection</h3>
            <label>
              Text size
              <select
                defaultValue="3"
                onChange={(e) => cmd("fontSize", e.target.value)}
              >
                {[10, 13, 16, 18, 24, 32, 48].map((v, i) => (
                  <option key={v} value={i + 1}>
                    {v} px
                  </option>
                ))}
              </select>
            </label>
            <label>
              Text colour
              <input
                type="color"
                onChange={(e) => cmd("foreColor", e.target.value)}
              />
            </label>
            <label>
              Page margins
              <input
                type="range"
                min="24"
                max="120"
                value={data.margin}
                onChange={(e) =>
                  update({
                    ...data,
                    insets: undefined,
                    margin: +e.target.value,
                  })
                }
              />
            </label>
            <details>
              <summary>Individual margins</summary>
              <label>
                Mirror margins
                <input
                  type="checkbox"
                  checked={!!data.mirrorMargins}
                  onChange={(e) =>
                    update({ ...data, mirrorMargins: e.target.checked })
                  }
                />
              </label>
              <label>
                Binding gutter (mm)
                <input
                  type="number"
                  min={0}
                  max={254}
                  step={0.01}
                  value={Number(
                    (((data.gutterTwips || 0) * 25.4) / 1440).toFixed(2),
                  )}
                  onChange={(e) =>
                    update({
                      ...data,
                      gutterTwips: Math.round(
                        (Math.max(0, Math.min(254, +e.target.value)) * 1440) /
                          25.4,
                      ),
                    })
                  }
                />
              </label>
              {!data.mirrorMargins && (
                <label>
                  Gutter at top
                  <input
                    type="checkbox"
                    checked={!!data.gutterAtTop}
                    onChange={(e) =>
                      update({ ...data, gutterAtTop: e.target.checked })
                    }
                  />
                </label>
              )}
              <small>
                These margins apply to the first section. Mirroring swaps inside
                and outside margins on even pages in print and PDF.
              </small>
              {["left", "right", "top", "bottom"].map((side) => (
                <label key={side}>
                  {data.mirrorMargins
                    ? { left: "Inside", right: "Outside" }[side] || side
                    : side}{" "}
                  (px)
                  <input
                    type="number"
                    min="0"
                    max="240"
                    value={data.insets?.[side] ?? data.margin}
                    onChange={(e) =>
                      update({
                        ...data,
                        insets: {
                          ...data.insets,
                          [side]: Math.min(240, Math.max(0, +e.target.value)),
                        },
                      })
                    }
                  />
                </label>
              ))}
            </details>
            <small>
              {data.paper ?? "A4"} · {pages} {pages === 1 ? "page" : "pages"}
            </small>
          </aside>
        )}
      </div>
      <Stats
        {...{
          data,
          root: content,
          zoom,
          setZoom,
          focus,
          setFocus,
          ruler,
          setRuler,
        }}
      />
    </>
  );
}
import {
  blocked,
  hiddenSheet,
  protectedSheet,
  toggleProtection,
} from "./sheetProtection";
export function Sheets({
  data,
  update: commit,
  idx: requested,
  index: activate,
  notice,
  send,
  openFile,
}) {
  const idx =
    data[requested] && !hiddenSheet(data[requested])
      ? requested
      : Math.max(
          0,
          data.findIndex((a) => !hiddenSheet(a)),
        );
  useEffect(() => {
    if (requested !== idx) activate(idx);
  }, [requested, idx]);
  let pending = data;
  const update = (next) => {
    const message = blocked(data, next);
    if (message) {
      notice(message);
      return;
    }
    pending = next;
    commit(next);
  };
  const index = (i) => {
    if (pending[i] && !hiddenSheet(pending[i])) activate(i);
    else if (pending[i]) notice("Unhide this sheet first");
  };
  const protection = (book = false) => {
    const key = book ? "structure" : "protect",
      target = book ? 0 : idx;
    const value = toggleProtection(
      data[target][key] || (book ? {} : { objects: "1", scenarios: "1" }),
      book ? "lockStructure" : "sheet",
    );
    commit(data.map((a, i) => (i === target ? { ...a, [key]: value } : a)));
  };

  const s = data[idx],
    [cell, focus] = useState("A1"),
    [filter, search] = useState(""),
    [top, scroll] = useState(0),
    [mode, inspect] = useState(""),
    [address, setAddress] = useState("A1"),
    box = useRef<HTMLDivElement>(null),
    [left, setLeft] = useState(0);
  const [printing, printMode] = useState(false);
  useEffect(() => {
    const before = () => flushSync(() => printMode(true)),
      after = () => printMode(false);
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);
  const engine = useMemo(() => calculator(), []);
  useEffect(() => () => engine.dispose(), [engine]);
  const [tool, setTool] = useState(""),
    [end, setEnd] = useState("A1"),
    [zoom, magnify] = useState(1),
    [focusMode, quiet] = useState(false),
    [preview, printPreview] = useState(false),
    [suggest, showSuggestions] = useState(false);
  const drag = useRef<any>(null);
  const selected = region(cell, end);
  const [finding, find] = useState<false | "replace" | "find">(false),
    [destination, travel] = useState(null);
  useEffect(() => {
    const shortcut = (e) => {
      if (e.key === "Escape") find(false);
      if (
        !e.altKey && (e.ctrlKey || e.metaKey) &&
        ["f", "h"].includes(e.key.toLowerCase()) &&
        !document.querySelector(".historyDialog")
      ) {
        e.preventDefault();
        find(e.key.toLowerCase() === "h" ? "replace" : "find");
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  const baseResults = useMemo(() => engine.run(data), [data]);
  const baseValues = baseResults[idx] || [];
  const change = (o) =>
    update(data.map((a, i) => (i === idx ? { ...s, ...o } : a)));
  const validation = (k) =>
    rowNum(k) > 1 && s.rules?.[prefix(k)]?.check
      ? s.rules[prefix(k)]
      : s.validations?.[k];
  // Ordinary editing only needs the viewport. Enumerate sparse rows for
  // filter, inspector and print operations, including generated spill rows.
  const needsRows = !!(filter || mode || preview || printing);
  const populated = useMemo(() => {
    if (!needsRows) return [];
    const rows = new Set([0, ...Object.keys(baseValues).map(Number)]);
    for (const key of Object.keys(s.cells)) rows.add(rowNum(key) - 1);
    return [...rows].sort((a, b) => a - b);
  }, [needsRows, s.cells, baseValues]);
  const rowHidden = (y) =>
    s.rowSettings?.[y + 1]?.hidden || s.rowSettings?.[y + 1]?.filtered;
  const hasSubtotals = useMemo(
    () =>
      !!filter &&
      data.some((sheet) =>
        Object.keys(sheet.cells).some((k) => {
          const v = sheet.cells[k];
          return (
            typeof v === "string" &&
            v.startsWith("=") &&
            /\b(?:SUBTOTAL|AGGREGATE)\s*\(/i.test(v)
          );
        }),
      ),
    [data, !!filter],
  );
  // Filter against unfiltered results so changes to a subtotal cannot feed back into its own criteria.
  const { calculated, matches } = useMemo(() => {
    if (!filter) return { calculated: baseResults, matches: null };
    const keep = new Set([0]),
      filteredRows = new Set<number>();
    for (const t of s.tables ?? []) {
      const r = rectangle(t.ref ?? "");
      if (r) {
        keep.add(r.y);
        if (t.totalsRow) keep.add(r.bottom);
      }
    }
    const term = filter.toLowerCase();
    const matches = populated.filter((y) => {
      if (
        !keep.has(y) &&
        !baseValues[y]?.some((v) => String(v).toLowerCase().includes(term))
      ) {
        filteredRows.add(y);
        return false;
      }
      return !rowHidden(y);
    });
    if (!hasSubtotals || !filteredRows.size)
      return { matches, calculated: baseResults };
    const preview = calculator();
    try {
      return {
        matches,
        calculated: preview.run(
          data.map((sheet, i) =>
            i === idx ? { ...sheet, filteredRows } : sheet,
          ),
        ),
      };
    } finally {
      preview.dispose();
    }
  }, [data, idx, filter, populated, baseResults]);
  const values = calculated[idx] || [];
  const shown = useMemo(
    () => matches ?? populated.filter((y) => !rowHidden(y)),
    [matches, populated, s.rowSettings],
  );
  const locks = useMemo(() => (s.locked || []).map(rectangle), [s.locked]);
  const locked = (k) =>
    (protectedSheet(s) && !s.editable?.[k]) ||
    locks.some((r) => inside(r, colNum(k), rowNum(k) - 1));
  const spill = (k) =>
    s.cells[k] == null && values[rowNum(k) - 1]?.[colNum(k)] != null;
  const width = (x) =>
    Math.max(54, Math.min(520, Math.round((s.widths?.[x] || 16) * 7 + 5)));
  const rowHeight = (y) =>
    rowHidden(y)
      ? 0
      : Math.max(
          28,
          Math.min(
            150,
            Math.round(((s.rowSettings?.[y + 1]?.height || 21) * 4) / 3),
          ),
        );
  function resizeColumn(x, w) {
    const widths = [...(s.widths || [])];
    widths[x] = (Math.max(54, Math.min(520, w)) - 5) / 7;
    change({ widths });
  }
  function resizeRow(y, h) {
    change({
      rowSettings: {
        ...s.rowSettings,
        [y + 1]: {
          ...s.rowSettings?.[y + 1],
          height: Math.max(28, Math.min(150, h)) * 0.75,
        },
      },
    });
  }
  function sizing(e, i, horizontal) {
    e.preventDefault();
    const initial = horizontal ? e.clientX : e.clientY;
    window.addEventListener(
      "pointerup",
      (a) =>
        horizontal
          ? resizeColumn(i, width(i) + (a.clientX - initial) / zoom)
          : resizeRow(i, rowHeight(i) + (a.clientY - initial) / zoom),
      { once: true },
    );
  }
  useEffect(() => {
    setEnd(cell);
  }, [cell, idx]);
  useEffect(() => {
    const release = () => {
      const d = drag.current;
      drag.current = null;
      if (
        d?.fill &&
        d.to &&
        colNum(d.to) >= d.r.right &&
        rowNum(d.to) - 1 >= d.r.bottom &&
        d.to !== d.r.b
      ) {
        try {
          change(extend(data, idx, d.r, d.to, d.series));
          setEnd(d.to);
        } catch (e) {
          notice(e.message);
        }
      }
    };
    const escape = (e) => {
      if (e.key === "Escape") {
        quiet(false);
        setTool("");
        setEnd(cell);
        showSuggestions(false);
        printPreview(false);
      }
    };
    window.addEventListener("pointerup", release);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("pointerup", release);
      window.removeEventListener("keydown", escape);
    };
  }, [cell, data, idx]);
  const offsets = useMemo(() => {
    const xs = [0],
      ys = Object.keys(s.rowSettings || {})
        .map(Number)
        .sort((a, b) => a - b);
    for (let x = 0; x < COLUMNS; x++) xs.push(xs[x] + width(x));
    // A saved filter may hide thousands of rows. Locate the cumulative
    // height adjustment without walking all hidden rows on each scroll.
    const offsets = [0];
    for (const n of ys)
      offsets.push(offsets[offsets.length - 1] + rowHeight(n - 1) - 28);
    const yPos = (y) =>
      y * 28 + offsets[lookup(y, ys.length, (i) => ys[i - 1])];
    function lookup(pos, max, fn) {
      let a = 0,
        b = max;
      while (a < b) {
        const mid = Math.ceil((a + b) / 2);
        if (fn(mid) <= pos) a = mid;
        else b = mid - 1;
      }
      return a;
    }
    return { xs, yPos, lookup };
  }, [s.widths, s.rowSettings]);
  const { xs, yPos, lookup } = offsets;

  const [viewport, resize] = useState([innerWidth, innerHeight]);
  useEffect(() => {
    const measure = () => resize([innerWidth, innerHeight]);
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  const rows = Math.ceil(viewport[1] / (28 * zoom)) + 16,
    cols = Math.ceil(viewport[0] / (90 * zoom)) + 10;
  const length = matches?.length ?? MAX,
    first = Math.min(Math.max(0, length - rows), Math.max(0, top - 7));
  useEffect(() => {
    box.current.scrollTop = 0;
    scroll(0);
  }, [idx, filter]);
  useEffect(
    () => setAddress(selected.size > 1 ? selected.ref : cell),
    [cell, end],
  );
  useEffect(() => {
    if (box.current) {
      box.current.scrollLeft = 0;
      setLeft(0);
    }
    focus("A1");
    setEnd("A1");
    search("");
    inspect("");
  }, [idx]);
  useEffect(() => {
    if (destination && idx === destination.i && !filter) {
      go(destination.k);
      travel(null);
    }
  }, [destination, idx, filter]);
  function go(k) {
    k = k.trim().toUpperCase();
    const range = rectangle(k);
    if (range) k = range.a;
    if (
      !/^[A-Z]{1,3}[1-9]\d{0,6}$/.test(k) ||
      colNum(k) >= COLUMNS ||
      rowNum(k) > MAX
    )
      return notice("Choose a cell from A1 to XFD1048576");
    const y = rowNum(k) - 1;
    search("");

    focus(k);
    setEnd(k);
    requestAnimationFrame(() => {
      box.current.scrollTop = yPos(Math.max(0, y - Math.max(3, freezeY)));
      box.current.scrollLeft =
        xs[Math.max(0, colNum(k) - Math.max(3, freezeX))];
      setLeft(lookup(box.current.scrollLeft, COLUMNS, (x) => xs[x]));
      scroll(lookup(box.current.scrollTop, MAX, yPos));
      requestAnimationFrame(() => {
        const input = box.current?.querySelector<HTMLInputElement>(
          '[aria-label="' + k + '"]',
        );
        input?.focus();
        if (range) setEnd(range.b);
        input?.scrollIntoView({ block: "nearest", inline: "nearest" });
      });
    });
  }
  const merges = useMemo(
    () => (s.merges || []).map(rectangle).filter(Boolean),
    [s.merges],
  );
  const parent = (k) =>
    merges.find((r) => inside(r, colNum(k), rowNum(k) - 1))?.a || k;
  const tableBoxes = useMemo(
    () => (s.tables ?? []).map((t) => rectangle(t.ref)).filter(Boolean),
    [s.tables],
  );
  function write(key, v) {
    if (locked(key) || spill(key))
      return notice("This cell is locked or generated by a formula");

    if (parent(key) !== key)
      return notice("Edit the top left cell of the merged range");

    if (!accepts(validation(key), v))
      return notice("This column has a validation rule");
    const parsed = parseCell(v, s.formats?.[key]);
    const patch = {
      ...(!protectedSheet(s) &&
      typeof parsed === "number" &&
      /^\d{4}-/.test(v) &&
      (!s.formats?.[key] || s.formats[key] === "General")
        ? { formats: { ...s.formats, [key]: "yyyy-mm-dd" } }
        : {}),
      cells: editedCells(s.cells, key, parsed),
    };
    try {
      const next = tableEdit(
        data,
        idx,
        key,
        v,
        patch,
        spill,
        engine.validTableFormula,
      );
      if (next) update(next);
      else change(patch);
    } catch (e) {
      notice(e.message);
    }
  }
  function sort(dir) {
    if (locks.length) return notice("Unlock ranges before sorting");
    if (merges.some((r) => r.bottom > 0))
      return notice("Unmerge data rows before sorting");

    let cells = { ...s.cells },
      column = colNum(cell);
    const raw = grid(s);
    let order = Object.keys(raw).map(Number)
      .slice(1)
      .filter((i) => raw[i].some((v) => v != null && v !== ""))
      .sort(
        (a, b) =>
          dir *
          String(values[a]?.[column] ?? "").localeCompare(
            String(values[b]?.[column] ?? ""),
            undefined,
            { numeric: true },
          ),
      );
    let dest = [...order].sort((a, b) => a - b);
    const used = sheetColumns(s);
    order.forEach((y, i) =>
      used.forEach((x) => {
        let key = addr(x, dest[i]);
        if (raw[y][x] == null) delete cells[key];
        else cells[key] = raw[y][x];
      }),
    );
    const moved = {};
    for (const field of ["extras", "styles", "formats", "validations"]) {
      const old = s[field] || {},
        next = { ...old };
      order.forEach((y, i) =>
        used.forEach((x) => {
          const from = addr(x, y),
            to = addr(x, dest[i]);
          if (old[from]) next[to] = old[from];
          else delete next[to];
        }),
      );
      moved[field] = next;
    }
    change({ cells, ...moved });
  }
  const start = Math.max(0, Math.min(COLUMNS - cols, left - 4));
  const headers = Array.from(
    { length: Math.min(COLUMNS - start, cols) },
    (_, i) => letter(start + i),
  );
  const pad = (n: number) =>
    n > 0 ? (
      <td style={{ minWidth: n, width: n, border: 0 }} aria-hidden="true" />
    ) : null;
  // Keep frozen bands mounted when the scrolling range is virtualized.
  const freezeX = Math.min(
    cols,
    Math.max(0, Math.floor(+s.freeze?.xSplit || 0)),
  );
  const freezeY = Math.min(
    rows,
    length,
    Math.max(0, Math.floor(+s.freeze?.ySplit || 0)),
  );
  const before = pad(xs[start] - xs[Math.min(start, freezeX)]),
    after = pad(xs[COLUMNS] - xs[start + headers.length]);
  const visible = [
    ...Array.from({ length: Math.min(freezeX, start) }, (_, i) => letter(i)),
    ...headers,
  ];
  const firstVisible = Array.from(
    { length: Math.min(freezeY, first) },
    (_, i) => i,
  ).filter((n) => matches || rowHeight(n));
  let last = first;
  for (let remaining = rows; remaining > 0 && last < length; last++) {
    if (!matches && !rowHeight(last)) continue;
    firstVisible.push(last);
    remaining--;
  }
  const pinnedHeight = (n) =>
    matches
      ? matches.slice(0, n).reduce((h, y) => h + rowHeight(y), 0)
      : yPos(n);
  const [audit, setAudit] = useState("");
  const [view, setView] = useState({
    grid: true,
    headings: true,
    bar: true,
    formulas: false,
  });
  const [draft, setDraft] = useState<string | null>(null);
  const formula = useRef<HTMLTextAreaElement>(null);
  function finishFormula(commit) {
    showSuggestions(false);
    if (commit && draft !== null) write(cell, draft);
    setDraft(null);
  }
  const query = String(draft ?? s.cells[cell] ?? "")
    .match(/^=([A-Za-z]+)$/)?.[1]
    ?.toUpperCase();

  const [picIndex,pickPicture]=useState(-1);
  const [ctxMenu, setCtxMenu] = useState<ContextState | null>(null);
  const [debugFormula, setDebugFormula] = useState(false);
  const [pageBreakMode, setPageBreakMode] = useState(false);
  const pics=s.pictures||[], pic=pics[picIndex];
  const movingSheetPic=useRef<{i:number,img:HTMLImageElement,x:number,y:number,ghost?:HTMLImageElement,chip?:HTMLDivElement,td?:HTMLElement}|null>(null);
  function stopSheetPicMove(){
    const m=movingSheetPic.current;
    m?.img?.classList.remove("pfDragOrigin");
    m?.ghost?.remove();
    m?.chip?.remove();
    m?.td?.classList.remove("pfDropCell");
    movingSheetPic.current=null;
    document.body.classList.remove("pfMoving");
  }
  useEffect(()=>stopSheetPicMove,[]);
  useEffect(()=>pickPicture(-1),[idx]);
  const patchPicture=patch=>change({pictures:pics.map((p,i)=>i===picIndex?{...p,...patch}:p)});
  function picSize(w,ratio){
    const width=Math.min(1600,1600*ratio,Math.max(1,w));
    return {width:Math.max(1,Math.round(width)),height:Math.max(1,Math.round(width/ratio))};
  }
  const photoPicker=usePhotoDrop(async(files,point)=>{
    if(protectedSheet(s))return notice("Unprotect this sheet to edit pictures.");
    if(pics.length+files.length>200)throw Error("A sheet can hold 200 pictures.");
    const key=point?.target.closest("td[data-cell]")?.getAttribute("data-cell")||cell;
    const added=await Promise.all(files.map(async(f,i)=>{
      const {w,h,src,alt}=await readPhoto(f);
      let url=src;
      if(f.type==="image/webp"){
        const c=document.createElement("canvas");c.width=w;c.height=h;
        c.getContext("2d").drawImage(await bitmap(src),0,0);url=c.toDataURL();
      }
      if(url.length>16000000||!url.startsWith("data:image/"))throw Error("Choose a smaller picture.");
      return {key:prefix(key)+Math.min(1048576,rowNum(key)+i),src:url,alt,...picSize(Math.min(260,w),w/h)};
    }));
    change({pictures:[...pics,...added]});pickPicture(pics.length);
  },notice);
  return (
    <>
      {finding && (
        <WorkbookFind
          key={finding}
          startReplace={finding === "replace"}
          apply={(next, count) => {
            update(next);
            find(false);
            notice("Updated " + count + " cells");
          }}
          data={data}
          results={calculated}
          idx={idx}
          close={() => find(false)}
          jump={(hit) => {
            find(false);
            search("");
            if (hiddenSheet(data[hit.i]))
              return notice("Unhide this sheet first");
            index(hit.i);
            travel(hit);
          }}
        />
      )}
      {photoPicker}
      <ContextMenu menu={ctxMenu} close={() => setCtxMenu(null)} />
      {debugFormula && (
        <FormulaDebugger
          cell={cell}
          raw={String(s.cells[cell] ?? "")}
          value={String(calculated[idx]?.[cell] ?? s.cells[cell] ?? "")}
          cells={s.cells}
          close={() => setDebugFormula(false)}
          jump={(ref) => {
            focus(ref);
            setEnd(ref);
          }}
        />
      )}
      {pic&&!protectedSheet(s)&&<PictureTools src={pic.src} target={()=>box.current?.querySelector('[data-picture="'+picIndex+'"]')}
        dismiss={()=>pickPicture(-1)} remove={()=>{change({pictures:pics.filter((_,i)=>i!==picIndex)});pickPicture(-1)}}
        resize={k=>patchPicture(picSize(pic.width*k,pic.width/pic.height))}
        apply={(src,ratio)=>patchPicture({src,...picSize(pic.width,ratio)})}/>}
      <SheetRibbon
        proofEditable={(k) =>
          !s.pivot && !s.modelReport && !s.query && !s.nativeViews?.length &&
          !locked(k) && !validation(k) && parent(k) === k &&
          !tableBoxes.some((t) => t.y === rowNum(k)-1 && inside(t,colNum(k),t.y))
        }
        fitSelection={() => {
          if (filter) return notice("Clear the filter to fit a range");
          const grid = box.current;
          const w =
            xs[selected.right + 1] -
            xs[selected.x] +
            xs[Math.min(freezeX, selected.x)] +
            65;
          const h =
            yPos(selected.bottom + 1) -
            yPos(selected.y) +
            yPos(Math.min(freezeY, selected.y)) +
            44;
          const fit =
            Math.floor(
              100 *
                Math.min(
                  (grid.clientWidth * zoom) / w,
                  (grid.clientHeight * zoom) / h,
                ),
            ) / 100;
          magnify(Math.max(0.5, Math.min(2, fit)));
          if (fit < 0.5) notice("Selection exceeds the viewport at 50%");
          requestAnimationFrame(() => {
            if (!grid.isConnected) return;
            grid.scrollLeft = Math.max(0, xs[selected.x] - xs[freezeX]);
            grid.scrollTop = Math.max(0, yPos(selected.y) - yPos(freezeY));
          });
        }}
        protection={protection}
        visibility={(i, state) =>
          update(data.map((a, j) => (j === i ? { ...a, state } : a)))
        }
        audit={audit}
        setAudit={setAudit}
        startFunction={(name) => {
          setView({ ...view, bar: true });
          setDraft("=" + name + "(");
          requestAnimationFrame(() => formula.current?.focus());
        }}
        {...{
          tool,
          setTool,
          zoom,
          magnify,
          focusMode,
          quiet,
          selected,
          values,
          view,
          setView,
          cell,
          change,
          data,
          s,
          idx,
          notice,
          write,
          go,
          inspect,
          sort,
          search,
          filter,
          find,
          printPreview,
          send,
          openFile,
          box,
        }}
      />
      {s.warning && (
        <div className="warnings">
          {s.warning}
          <button onClick={() => change({ warning: null })}>Dismiss</button>
        </div>
      )}
      {mode === "Note" ? (
        <div className="tools rangeTools">
          <b>{cell}</b>
          <input
            className="grow"
            aria-label="Cell note text"
            placeholder="Add a note to this cell"
            value={s.extras?.[cell]?.note || ""}
            onChange={(e) =>
              change({
                extras: {
                  ...s.extras,
                  [cell]: {
                    ...s.extras?.[cell],
                    note: e.target.value,
                    author: "Omega Office",
                  },
                },
              })
            }
          />
          <small>{s.extras?.[cell]?.author}</small>
          <button onClick={() => inspect("")}>Done</button>
        </div>
      ) : mode === "Format" ? (
        <FormatRange
          key={idx + selected.ref}
          {...{ s, cell: selected.ref, change, notice }}
          close={() => inspect("")}
        />
      ) : (
        mode && (
          <Inspector
            {...{
              s,
              cell,
              change,
              values,
              shown,
              mode,
              notice,
            }}
            close={() => inspect("")}
          />
        )
      )}
      {view.bar && (
        <div className="tools srFormula">
          <input
            aria-label="Go to cell"
            title="Enter an address and press Enter"
            style={{ width: 98 }}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") go(address);
            }}
          />
          <button
            title="Cancel entry"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => finishFormula(false)}
          >
            <X />
          </button>
          <button
            title="Accept entry"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => finishFormula(true)}
          >
            ✓
          </button>
          <button title="Function browser" onClick={() => setTool("Formulas")}>
            <i>ƒx</i>
          </button>
          <textarea
            ref={formula}
            rows={1}
            className="grow"
            aria-label="Formula"
            onFocus={() => showSuggestions(true)}
            onBlur={() => finishFormula(true)}
            value={draft ?? String(s.cells[cell] ?? "")}
            onChange={(e) => {
              setDraft(e.target.value);
              showSuggestions(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                finishFormula(false);
              }
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
          />
          {suggest && query && (
            <div className="formulaSuggest">
              {[...functionLookup(data, idx).keys(), ...formulaNames]
                .filter((n) => n.startsWith(query))
                .slice(0, 7)
                .map((n) => (
                  <button
                    key={n}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setDraft("=" + n + "(");
                    }}
                  >
                    {n}
                  </button>
                ))}
            </div>
          )}
          <Analysis
            {...{ s, cell, write, change, data, idx, index, update, notice }}
          />
          <SheetProBar
            debugging={debugFormula}
            onDebug={() => setDebugFormula((v) => !v)}
            pageBreakMode={pageBreakMode}
            onTogglePageBreak={() => setPageBreakMode((v) => !v)}
            onFlashFill={() => {
              if (protectedSheet(s)) return notice("Unprotect this sheet first");
              const col = colNum(cell);
              const r = rowNum(cell); // 1-based
              if (col < 1 || r < 2) return notice("Enter an example value next to a source column first");
              const srcCol = col - 1;
              const sampleSrc = String(s.cells[addr(srcCol, r - 2)] ?? "");
              const sampleDst = String(s.cells[addr(col, r - 2)] ?? "");
              if (!sampleSrc || !sampleDst) return notice("Put an example in the row above (" + addr(col, r - 2) + ")");
              const nextCells: Record<string, any> = { ...s.cells };
              let filled = 0;
              let skipped = 0;
              for (let y = r - 1; y < r + 2000; y++) {
                const sv = String(s.cells[addr(srcCol, y)] ?? "");
                if (!sv) break;
                const dstKey = addr(col, y);
                if (nextCells[dstKey] !== undefined && String(nextCells[dstKey]).trim() !== "") {
                  skipped++;
                  continue;
                }
                const val = detectFlashFillValue(sv, sampleSrc, sampleDst);
                if (val !== null) {
                  nextCells[dstKey] = val;
                  filled++;
                }
              }
              if (!filled) return notice(skipped ? "All target cells already contain data" : "Could not detect a Flash Fill pattern from " + addr(col, r - 2));
              change({ cells: nextCells });
              notice("Flash Fill completed " + filled + " cells" + (skipped ? ` (${skipped} kept)` : ""));
            }}
          />
        </div>
      )}
      <div className="sheetBody"
        onPointerDownCapture={e=>{
          const node=(e.target as HTMLElement).closest<HTMLImageElement>("[data-picture]");
          const next=node?+node.dataset.picture:-1;
          pickPicture(next);
          if(node&&e.button===0&&!protectedSheet(s)&&pics[next]){
            e.preventDefault();
            node.setPointerCapture(e.pointerId);
            movingSheetPic.current={i:next,img:node,x:e.clientX,y:e.clientY};
          }
        }}
        onPointerMove={e=>{
          const d=movingSheetPic.current;
          if(!d||!e.buttons)return;
          if(!d.ghost){
            if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<4)return;
            d.img.classList.add("pfDragOrigin");
            const ghost=d.ghost=new Image();
            ghost.src=d.img.src;ghost.className="pfGhost";ghost.alt="";
            document.body.append(ghost);
            const chip=d.chip=document.createElement("div");
            chip.className="pfDropChip";
            chip.style.display="none";
            document.body.append(chip);
            document.body.classList.add("pfMoving");
          }
          d.ghost.style.left=e.clientX+16+"px";
          d.ghost.style.top=e.clientY+16+"px";
          const wrap=box.current as HTMLElement|null;
          if(wrap){
            const wb=wrap.getBoundingClientRect();
            if(e.clientY<wb.top+44)wrap.scrollTop-=16;
            else if(e.clientY>wb.bottom-44)wrap.scrollTop+=16;
            if(e.clientX<wb.left+56)wrap.scrollLeft-=20;
            else if(e.clientX>wb.right-44)wrap.scrollLeft+=20;
          }
          const td=document.elementsFromPoint(e.clientX,e.clientY).find(n=>n.matches("td[data-cell]")) as HTMLElement|undefined;
          if(d.td&&d.td!==td)d.td.classList.remove("pfDropCell");
          d.td=td;
          if(td){
            td.classList.add("pfDropCell");
            if(d.chip){
              d.chip.style.display="block";
              d.chip.textContent="→ "+td.getAttribute("data-cell");
              d.chip.style.left=e.clientX+16+"px";
              d.chip.style.top=e.clientY-24+"px";
            }
          }else if(d.chip){
            d.chip.style.display="none";
          }
        }}
        onPointerUp={e=>{
          const d=movingSheetPic.current;
          if(!d)return;
          try{
            if(d.ghost&&!protectedSheet(s)&&pics[d.i]){
              const key=document.elementsFromPoint(e.clientX,e.clientY).find(n=>n.matches("td[data-cell]"))?.getAttribute("data-cell");
              if(key&&key!==pics[d.i].key){
                change({pictures:pics.map((p,i)=>i===d.i?{...p,key}:p)});
                pickPicture(d.i);
              }
            }
          }finally{stopSheetPicMove()}
        }}
        onLostPointerCapture={stopSheetPicMove}
        onPointerCancel={stopSheetPicMove}
        onDragStart={e=>{
          if((e.target as HTMLElement).matches("[data-picture]"))e.preventDefault();
        }}>
        <AuditPane
          {...{ audit, setAudit, box, engine, idx, data, cell, calculated }}
          jump={(hit) => {
            search("");
            if (hiddenSheet(data[hit.i]))
              return notice("Unhide this sheet first");
            index(hit.i);
            travel(hit);
          }}
        />
        {tool && (
          <Desk
            key={tool + idx}
            {...{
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
            }}
          />
        )}
        <div
          className={
            "gridwrap" +
            (view.grid ? "" : " srNoGrid") +
            (view.headings ? "" : " srNoHead")
          }
          style={{ zoom }}
          ref={box}
          onScroll={(e) => {
            scroll(
              lookup(
                e.currentTarget.scrollTop,
                MAX,
                matches ? (y) => y * 28 : yPos,
              ),
            );
            setLeft(lookup(e.currentTarget.scrollLeft, COLUMNS, (x) => xs[x]));
          }}
        >
          <table
            className={"grid sheetGrid" + (freezeX ? " pinnedX" : "")}
            onCopy={(e) => {
              if (selected.size <= 1 || selected.size > 20000) return;
              const cells = [];
              each(selected, (k, x, y) => {
                if (x === selected.x) cells.push([]);
                cells.at(-1).push(values[y]?.[x] ?? "");
              });
              e.preventDefault();
              e.clipboardData.setData(
                "text/plain",
                cells.map((row) => row.join("\t")).join("\n"),
              );
            }}
            onPointerMove={(e) => {
              if (!drag.current || !e.buttons) return;
              const node = document
                .elementFromPoint(e.clientX, e.clientY)
                ?.closest("td[data-cell]") as HTMLElement;
              if (node) {
                drag.current.to = node.dataset.cell;
                setEnd(node.dataset.cell);
              }
            }}
          >
            <thead>
              <tr>
                <th />
                {visible.map((c) => (
                  <React.Fragment key={c}>
                    {c === headers[0] && before}
                    <th
                      className={
                        colNum(c) >= selected.x && colNum(c) <= selected.right
                          ? "srCurrent"
                          : ""
                      }
                      style={{
                        width: width(colNum(c)),
                        minWidth: width(colNum(c)),
                        ...(colNum(c) < freezeX
                          ? { left: 48 + xs[colNum(c)], zIndex: 8 }
                          : {}),
                      }}
                    >
                      {c}
                      <i
                        className="colGrip"
                        title={"Resize " + c}
                        onPointerDown={(e) => sizing(e, colNum(c), true)}
                      />
                    </th>
                  </React.Fragment>
                ))}
                {after}
              </tr>
            </thead>
            <tbody>
              {firstVisible.map((n, i) => {
                const y = matches ? matches[n] : n;
                const frozen = n < freezeY;
                return (
                  <React.Fragment key={y}>
                    {first > freezeY &&
                      n >= first &&
                      (i === 0 || firstVisible[i - 1] < first) && (
                        <tr
                          aria-hidden="true"
                          style={{
                            height:
                              (matches ? first * 28 : yPos(first)) -
                              pinnedHeight(freezeY),
                          }}
                        >
                          <td
                            colSpan={
                              visible.length +
                              1 +
                              Number(!!before) +
                              Number(!!after)
                            }
                          />
                        </tr>
                      )}
                    <tr
                      className={frozen ? "frozen" : ""}
                      style={
                        {
                          height: rowHeight(y),
                          "--frozen-top": frozen
                            ? 29 + pinnedHeight(n) + "px"
                            : undefined,
                        } as React.CSSProperties
                      }
                    >
                      <th
                        className={
                          y >= selected.y && y <= selected.bottom
                            ? "srCurrent"
                            : ""
                        }
                      >
                        {y + 1}
                        <i
                          title={"Resize row " + (y + 1)}
                          className="rowGrip"
                          onPointerDown={(e) => sizing(e, y, false)}
                        />
                      </th>
                      {visible.map((c, i) => {
                        const x = colNum(c);
                        let k = addr(x, y);
                        const merged = merges.find((r) => inside(r, x, y));
                        const span =
                          merged && x === merged.x && y === merged.y
                            ? Math.min(
                                merged.right + 1,
                                start + headers.length,
                              ) - x
                            : 1;
                        if (
                          merged &&
                          x > merged.x &&
                          merged.x >= start &&
                          y === merged.y
                        )
                          return null;
                        const secondary = merged && merged.a !== k;
                        return (
                          <React.Fragment key={c}>
                            {c === headers[0] && before}
                            <td
                              data-cell={k}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                const picNode = (e.target as HTMLElement).closest<HTMLElement>("[data-picture]");
                                if (picNode && !protectedSheet(s)) {
                                  const pi = +picNode.dataset.picture;
                                  pickPicture(pi);
                                  setCtxMenu({x:e.clientX,y:e.clientY,items:[
                                    {label:"Picture Format…",shortcut:"Ctrl+Alt+F",run:()=>{pickPicture(pi);setTimeout(()=>window.dispatchEvent(new KeyboardEvent("keydown",{ctrlKey:true,altKey:true,code:"KeyF",key:"f"})),0)}},
                                    {separator:true},
                                    {label:"Delete picture",danger:true,run:()=>{change({pictures:pics.filter((_,i)=>i!==pi)});pickPicture(-1)}},
                                  ]});
                                  return;
                                }
                                focus(k);
                                setEnd(k);
                                const rawVal = String(s.cells[k] ?? "");
                                const hasVal = rawVal !== "";
                                const isFormula = rawVal.startsWith("=");
                                const isRange = selected.a !== selected.b;
                                const isProt = protectedSheet(s);
                                setCtxMenu({x:e.clientX,y:e.clientY,items:[
                                  ...(isFormula
                                    ? [
                                        {label:"Debug formula…",run:()=>setDebugFormula(true)},
                                        {label:"Copy formula",run:()=>{navigator.clipboard?.writeText?.(rawVal).catch(()=>{});notice("Formula copied")}},
                                        {label:"Copy evaluated value",run:()=>{const v=String(values[y]?.[x]??"");navigator.clipboard?.writeText?.(v).catch(()=>{});notice("Value copied")}},
                                        {separator:true as const},
                                      ]
                                    : []),
                                  {label:"Copy",shortcut:"Ctrl+C",disabled:!hasVal,run:()=>navigator.clipboard?.writeText?.(rawVal).catch(()=>{})},
                                  {label:"Cut",shortcut:"Ctrl+X",disabled:isProt||!hasVal,run:()=>{navigator.clipboard?.writeText?.(rawVal).catch(()=>{});write(k,"")}},
                                  {label:"Paste",shortcut:"Ctrl+V",disabled:isProt,run:()=>navigator.clipboard?.readText?.().then(t=>t!==undefined&&write(k,t)).catch(()=>notice("Use Ctrl+V to paste"))},
                                  {label:"Clear contents",disabled:isProt||!hasVal,run:()=>write(k,"")},
                                  {separator:true},
                                  ...(isRange
                                    ? [
                                        {label:"Merge / range tools…",disabled:isProt,run:()=>setTool("Cells")},
                                      ]
                                    : [
                                        {label:"Cell tools…",run:()=>setTool("Cells")},
                                      ]),
                                  {label:"Insert picture…",shortcut:"Ctrl+Alt+I",disabled:isProt,run:()=>window.dispatchEvent(new KeyboardEvent("keydown",{ctrlKey:true,altKey:true,code:"KeyI",key:"i"}))},
                                  {label:"Find & replace…",shortcut:"Ctrl+F",run:()=>find("find")},
                                ]});
                              }}
                              onPointerDown={(e) => {
                                if (e.button !== 0 || e.target instanceof HTMLImageElement) return;
                                if (e.shiftKey) {
                                  e.preventDefault();
                                  setEnd(k);
                                  return;
                                }
                                drag.current = { fill: false };
                                setEnd(k);
                              }}
                              colSpan={span}
                              className={
                                (s.extras?.[k]?.note ? "hasNote " : "") +
                                (pageBreakMode && (y + 1) % 30 === 0 ? "slPageBreakRow " : "") +
                                (pageBreakMode && (x + 1) % 8 === 0 ? "slPageBreakCol " : "") +
                                (inside(selected, x, y) ? "inRange " : "") +
                                (cell === k ? "activeCell " : "") +
                                (locked(k)
                                  ? "locked "
                                  : s.editable?.[k]
                                    ? "editableCell "
                                    : "") +
                                (spill(k) ? "spilled" : "")
                              }
                              style={{
                                ...s.styles[secondary ? merged.a : k],
                                ...(x < freezeX
                                  ? {
                                      position: "sticky",
                                      left: 48 + xs[x],
                                      zIndex: frozen ? 4 : 2,
                                    }
                                  : {}),
                                ...paint(
                                  y ? s.rules?.[c] : null,
                                  values[y]?.[x],
                                ),
                              }}
                            >
                              <InputCell
                                wrapped={
                                  s.styles[secondary ? merged.a : k]
                                    ?.whiteSpace === "pre-wrap"
                                }
                                readOnly={!!secondary || locked(k) || spill(k)}
                                title={
                                  secondary
                                    ? "Merged with " + merged.a
                                    : s.extras?.[k]?.note || s.extras?.[k]?.link
                                }
                                rule={validation(k)}
                                notice={notice}
                                deferWrite={tableBoxes.some(
                                  (r) =>
                                    x >= r.x &&
                                    x <= r.right &&
                                    y >= r.y &&
                                    y <= r.bottom + 1,
                                )}
                                onWrite={(v) => write(k, v)}
                                aria-label={k}
                                style={{
                                  width: xs[x + span] - xs[x] - 1,
                                  height: rowHeight(y) - 1,
                                  textAlign: "inherit",
                                  textDecoration: "inherit",
                                }}
                                onFocus={(e) => {
                                  // Select after switching from the formatted result to the editable formula.
                                  flushSync(() => {
                                    focus(k);
                                    setEnd(k);
                                  });
                                  e.target.select();
                                }}
                                onKeyDown={(e) => {
                                  if (
                                    e.ctrlKey &&
                                    e.key.toLowerCase() === "d" &&
                                    selected.size > 1
                                  ) {
                                    e.preventDefault();
                                    try {
                                      change(
                                        extend(
                                          data,
                                          idx,
                                          region(
                                            selected.a,
                                            keyAt(selected.right, selected.y),
                                          ),
                                          selected.b,
                                          false,
                                        ),
                                      );
                                    } catch (err) {
                                      notice(err.message);
                                    }
                                    return;
                                  }
                                  if (e.key === "Delete" && selected.size > 1) {
                                    e.preventDefault();
                                    try {
                                      editing(s, selected);
                                      const cells = { ...s.cells };
                                      each(selected, (k) => delete cells[k]);
                                      change({ cells });
                                    } catch (err) {
                                      notice(err.message);
                                    }
                                    return;
                                  }
                                  const delta = {
                                    Enter: [0, 1],
                                    Tab: [1, 0],
                                    ArrowDown: [0, 1],
                                    ArrowUp: [0, -1],
                                    ArrowLeft: [-1, 0],
                                    ArrowRight: [1, 0],
                                  }[e.key];
                                  if (delta && !e.altKey) {
                                    e.preventDefault();
                                    const dx = delta[0],
                                      dy = delta[1],
                                      back =
                                        e.shiftKey && !e.key.startsWith("Arrow")
                                          ? -1
                                          : 1;
                                    const stretch =
                                      e.shiftKey && e.key.startsWith("Arrow");
                                    const nx =
                                        (stretch ? colNum(end) : x) + dx * back,
                                      ny =
                                        (stretch ? rowNum(end) - 1 : y) +
                                        dy * back;
                                    if (
                                      nx >= 0 &&
                                      nx < COLUMNS &&
                                      ny >= 0 &&
                                      ny < MAX
                                    ) {
                                      const next = keyAt(nx, ny);
                                      if (stretch) setEnd(next);
                                      else {
                                        const target =
                                          box.current.querySelector<HTMLInputElement>(
                                            '[aria-label="' + next + '"]',
                                          );
                                        if (target) target.focus();
                                        else if (!matches) go(next);
                                      }
                                    }
                                  }
                                }}
                                value={
                                  (cell === k ||
                                    (view.formulas &&
                                      String(s.cells[k]).startsWith("="))) &&
                                  !spill(k)
                                    ? String(s.cells[k] ?? "")
                                    : display(values[y]?.[x], s.formats?.[k])
                                }

                                onPaste={(e) => {
                                  let str = e.clipboardData.getData("text");
                                  if (!/[\t\n]/.test(str)) return;
                                  e.preventDefault();
                                  let cells = { ...s.cells },
                                    rejected = false;
                                  str
                                    .trimEnd()
                                    .split(/\r?\n/)
                                    .forEach((r, j) =>
                                      r.split("\t").forEach((v, i) => {
                                        if (
                                          x + i < COLUMNS &&
                                          y + j < MAX &&
                                          !locked(addr(x + i, y + j)) &&
                                          !spill(addr(x + i, y + j)) &&
                                          parent(addr(x + i, y + j)) ===
                                            addr(x + i, y + j) &&
                                          accepts(
                                            validation(addr(x + i, y + j)),
                                            v,
                                          )
                                        )
                                          cells[addr(x + i, y + j)] = parseCell(
                                            v,
                                            s.formats?.[addr(x + i, y + j)],
                                          );
                                        else rejected = true;
                                      }),
                                    );
                                  if (rejected)
                                    return notice(
                                      "Paste cancelled. Check column rules and sheet boundaries.",
                                    );
                                  change({ cells });
                                }}
                              />
                              {s.sparklines?.[k] &&
                                (values[y]?.[x] ?? "") === "" && (
                                  <Sparkline
                                    model={s.sparklines[k]}
                                    values={values}
                                  />
                                )}
                              <CellPictures images={s.pictures} k={k} />
                              {k === selected.b && (
                                <i
                                  className="fillHandle"
                                  title="Drag to fill · Shift for series"
                                  onPointerDown={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    drag.current = {
                                      fill: true,
                                      r: selected,
                                      series: e.shiftKey,
                                    };
                                  }}
                                />
                              )}
                            </td>
                          </React.Fragment>
                        );
                      })}
                      {after}
                    </tr>
                  </React.Fragment>
                );
              })}
              {length > last && (
                <tr
                  aria-hidden="true"
                  style={{
                    height: matches
                      ? (length - last) * 28
                      : yPos(length) - yPos(last),
                  }}
                >
                  <td
                    colSpan={
                      visible.length + 1 + Number(!!before) + Number(!!after)
                    }
                  />
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Paper
          {...{ s, values, printing, preview }}
          shown={shown}
          close={() => printPreview(false)}
        />
      </div>
      {(s.visuals || []).map((v, i) => (
        <Visual
          key={i}
          v={v}
          values={values}
          notice={notice}
          change={(o) =>
            change({
              visuals: s.visuals.map((a, j) => (i === j ? { ...a, ...o } : a)),
            })
          }
          remove={() =>
            change({ visuals: s.visuals.filter((_, j) => i !== j) })
          }
        />
      ))}
      {s.chart && !tool && !audit && !focusMode && (
        <div className="chart">
          <b>{s.chart} chart</b>
          <button onClick={() => change({ chart: "" })}>
            <X />
          </button>
          <Range {...{ s, change, values }} />
          <Chart rows={series(s, values)} kind={s.chart} />
        </div>
      )}
      <div className="tools sheetTabs">
        {data.map(
          (a, i) =>
            !hiddenSheet(a) && (
              <button
                className={idx === i ? "chosen" : ""}
                key={i}
                onClick={() => {
                  index(i);
                  focus("A1");
                  search("");
                }}
              >
                {a.name}
              </button>
            ),
        )}
        <button
          title="New sheet"
          onClick={() => {
            let n = data.length + 1;
            while (data.some((a) => a.name === "Sheet " + n)) n++;
            update([...data, sheet("Sheet " + n)]);
            index(data.length);
          }}
        >
          <Plus />
        </button>
        <div className="grow" />
        {selected.size > 1 &&
          selected.size <= 20000 &&
          (() => {
            let sum = 0,
              count = 0;
            each(selected, (_, x, y) => {
              const v = values[y]?.[x];
              if (typeof v === "number") {
                sum += v;
                count++;
              }
            });
            return (
              <small>
                {count} values · Sum {sum.toLocaleString("en-IN")}
              </small>
            );
          })()}
      </div>
    </>
  );
}
// Independent CSS transforms leave the animation transform available.
function objectOrientation(it) {
  return {
    rotate: it.rotate ? it.rotate + "deg" : undefined,
    scale:
      it.flipH || it.flipV
        ? (it.flipH ? "-1" : "1") + " " + (it.flipV ? "-1" : "1")
        : undefined,
  };
}
export function SlideView({
  s,
  select = null,
  motion = false,
  cue = Infinity,
  previous = null,
  outgoing = false,
  selected = -1,
  move = null,
}: any) {
  const { width, height } = slideSize(s);
  const drag = useRef<any>(null),
    stage = useRef<HTMLDivElement>(null);
  const [randomEffect] = useState(
    () => transitions[3 + Math.floor(Math.random() * (transitions.length - 4))],
  );
  const effect =
    s.transition === "Random" ? randomEffect : (s.transition ?? "Fade");
  const option = motion ? optionFor(effect, s.transitionOption) : undefined;
  useLayoutEffect(() => {
    if (!motion || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    if(effect==="Morph" && previous)
      return morph(stage.current,stage.current.parentElement.querySelector<HTMLElement>(".prOutgoing"),previous,s,option);
    if(advanced.has(effect))return playAdvanced(stage.current,stage.current.parentElement.querySelector<HTMLElement>(".prOutgoing"),effect,option,s.speed??0.8);
    const animation = revealTiles(
      stage.current,
      effect,
      s.speed ?? 0.8,
      option,
    );
    return () => animation?.cancel();
  }, [motion, effect, s.speed, option]);
  const played = useRef(new Map());
  useLayoutEffect(() => {
    if (!motion) return;
    stage.current.querySelectorAll<HTMLElement>(".item").forEach((node, i) => {
      const item = s.items[i];
      if (followCue(item) > cue) {
        played.current.get(i)?.cancel();
        played.current.delete(i);
        return;
      }
      if (!played.current.has(i))
        played.current.set(i, animateItem(node, item));
    });
  }, [motion, cue, s]);
  useLayoutEffect(() => {
    if (
      !motion ||
      s.transition !== "Move" ||
      !previous ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const root = stage.current,
      scale = root.clientWidth / width;
    root.querySelectorAll<HTMLElement>(".item").forEach((element, i) => {
      const a = previous.items[i],
        b = s.items[i];
      const matched = a && !!a.src === !!b.src && !!a.shape === !!b.shape;
      const start = matched
        ? {
            transform:
              "translate(" +
              (a.x - b.x) * scale +
              "px," +
              (a.y - b.y) * scale +
              "px) scale(" +
              a.w / Math.max(1, b.w) +
              "," +
              a.h / Math.max(1, b.h) +
              ")",
            color: a.color,
            backgroundColor: a.shape ? a.color : "transparent",
          }
        : { opacity: 0 };
      element.animate([start, { transform: "none", opacity: 1 }], {
        duration: 1000 * (s.speed ?? 0.8),
        easing: "cubic-bezier(.3,0,.2,1)",
        fill: "backwards",
      });
    });
  }, [motion, s, previous]);
  return (<>
      {motion && (advanced.has(effect)||effect==="Morph") && previous && <SlideView s={previous} outgoing />}
    <div
      className={outgoing ? "prOutgoing" : "slide"}
      aria-hidden={outgoing||undefined}
      data-advanced={motion && advanced.has(effect) || undefined}
      ref={stage}
      data-transition={motion ? effect : undefined}
      data-option={option}
      style={{
        ...transitionStyle(effect, option),
        aspectRatio: String(width / height),
        ...{ "--deck-ratio": width / height },
        animationDuration: motion ? (s.speed ?? 0.8) + "s" : undefined,
        backgroundColor: s.bg.startsWith("data:") ? "white" : s.bg,
      }}
      onPointerDown={() => select?.(-1)}
    >
      {s.bg.startsWith("data:") && <img className="back" src={s.bg} />}
      {decoration(s).map((it, i) => (
        <span
          key={"decor" + i}
          data-decoration=""
          style={{
            position: "absolute",
            pointerEvents: "none",
            ...objectOrientation(it),
            left: it.x / (width / 100) + "%",
            top: it.y / (height / 100) + "%",
            width: it.w / (width / 100) + "%",
            fontSize: it.size / (width / 100) + "cqw",
            fontFamily: it.font,
            fontWeight: it.bold === false ? 400 : 700,
            fontStyle: it.italic ? "italic" : "normal",
            textDecoration: it.underline ? "underline" : "none",
            textAlign: it.align,
            whiteSpace: "pre-wrap",
            height: it.h / (height / 100) + "%",
            background: it.shape ? it.color : undefined,
            color: it.color,
          }}
        >
          {it.src ? (
            <img
              src={it.src}
              alt={it.alt || ""}
              style={{ width: "100%", height: "100%" }}
            />
          ) : (
            it.text
          )}
        </span>
      ))}
      {s.items.map((it, i) => (
        <div
          key={i}
          data-enter={
            motion && s.transition !== "Move"
              ? (!it.enter || it.enter === "None") && it.delay > 0
                ? "Timed appearance"
                : it.enter
              : undefined
          }
          className={
            outgoing ? "prOldItem" : selected === i
              ? "item marked"
              : together(it, s.items[selected])
                ? "item grouped"
                : "item"
          }
          onPointerDown={(e) => {
            if (!move || e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            select(i);
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = [e.clientX, e.clientY, it.x, it.y, false, null];
          }}
          onPointerUp={() => {
            const ui = drag.current?.[5];
            ui?.chip?.remove(); ui?.v?.remove(); ui?.h?.remove();
            document.body.classList.remove("pfMoving");
            drag.current = null;
          }}
          onPointerCancel={() => {
            const ui = drag.current?.[5];
            ui?.chip?.remove(); ui?.v?.remove(); ui?.h?.remove();
            document.body.classList.remove("pfMoving");
            drag.current = null;
          }}
          onLostPointerCapture={() => {
            const ui = drag.current?.[5];
            ui?.chip?.remove(); ui?.v?.remove(); ui?.h?.remove();
            document.body.classList.remove("pfMoving");
            drag.current = null;
          }}
          onPointerMove={(e) => {
            if (!drag.current || !e.buttons) return;
            const slideEl = e.currentTarget.parentElement!;
            let [a, b, x, y, started, ui] = drag.current;
            const k = width / slideEl.clientWidth;
            let dx = (e.clientX - a) * k;
            let dy = (e.clientY - b) * k;
            if (!started && Math.hypot(e.clientX - a, e.clientY - b) < 3) return;
            if (!ui) {
              document.body.classList.add("pfMoving");
              const chip = document.createElement("div");
              chip.className = "pfDropChip";
              document.body.append(chip);
              const v = document.createElement("div");
              v.className = "pfGuide v"; v.style.display = "none";
              const h = document.createElement("div");
              h.className = "pfGuide h"; h.style.display = "none";
              slideEl.append(v, h);
              ui = { chip, v, h };
              drag.current[5] = ui;
            }
            if (e.shiftKey) {
              if (Math.abs(dx) >= Math.abs(dy)) dy = 0;
              else dx = 0;
            }
            let nx = Math.round(x + dx);
            let ny = Math.round(y + dy);
            const snap = 7;
            let showV: number | null = null, showH: number | null = null;
            if (!e.altKey) {
              const siblings = s.items.filter((_, j) => j !== i);
              const snapped = computeSnapGuides({
                nx,
                ny,
                w: it.w,
                h: it.h,
                width,
                height,
                siblings,
                threshold: 7,
              });
              nx = snapped.x;
              ny = snapped.y;
              showV = snapped.showV;
              showH = snapped.showH;
            }
            // Keep at least 24 units visible on canvas so items can't get lost off-slide.
            nx = Math.max(24 - it.w, Math.min(width - 24, nx));
            ny = Math.max(24 - it.h, Math.min(height - 24, ny));
            ui.v.style.display = showV !== null ? "block" : "none";
            if (showV !== null) ui.v.style.left = (showV / width) * 100 + "%";
            ui.h.style.display = showH !== null ? "block" : "none";
            if (showH !== null) ui.h.style.top = (showH / height) * 100 + "%";
            ui.chip.textContent = `${nx}, ${ny}`;
            ui.chip.style.left = e.clientX + 16 + "px";
            ui.chip.style.top = e.clientY + 16 + "px";
            move(i, { x: nx, y: ny }, !started);
            drag.current[4] = true;
          }}
          style={{
            ...objectOrientation(it),
            display: motion && (it.cue || 0) > cue ? "none" : undefined,
            animationDelay: motion ? (it.delay ?? 0) + "s" : undefined,
            ...transitionStyle(effect, option),
            animationDuration: motion ? (it.duration ?? 0.65) + "s" : undefined,
            fontWeight: it.bold === false ? 400 : 700,
            fontStyle: it.italic ? "italic" : "normal",
            textDecoration: it.underline ? "underline" : "none",
            textAlign: it.align,
            fontFamily: it.font,
            color: it.color,
            background: it.shape ? it.color : undefined,
            fontSize: it.size / (width / 100) + "cqw",
            left: it.x / (width / 100) + "%",
            top: it.y / (height / 100) + "%",
            width: it.w / (width / 100) + "%",
            height: it.h / (height / 100) + "%",
          }}
        >
          {motion && it.video ? (
            <video
              style={{ width: "100%", height: "100%" }}
              onClick={(e) => e.stopPropagation()}
              controls
              poster={it.src}
              src={it.video}
            />
          ) : it.src ? (
            <img draggable={false} alt={it.alt || ""} src={it.src} />
          ) : (
            it.text
          )}
          {move && !outgoing && selected === i && (
            <span
              className="slRotateHandle"
              role="slider"
              aria-label="Rotate object"
              title="Drag to rotate (Shift snaps to 15°)"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                const itemEl = e.currentTarget.parentElement!;
                const box = itemEl.getBoundingClientRect();
                const cx = box.left + box.width / 2;
                const cy = box.top + box.height / 2;
                const chip = document.createElement("div");
                chip.className = "pfDropChip";
                document.body.append(chip);
                const handle = e.currentTarget;
                handle.setPointerCapture(e.pointerId);
                let first = true;
                const onMove = (ev: PointerEvent) => {
                  let deg = Math.round(
                    (Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180) /
                      Math.PI,
                  );
                  deg = ((deg % 360) + 360) % 360;
                  if (ev.shiftKey) deg = Math.round(deg / 15) * 15;
                  chip.textContent = deg + "°";
                  chip.style.left = ev.clientX + 16 + "px";
                  chip.style.top = ev.clientY - 24 + "px";
                  move(i, { rotate: deg }, first);
                  first = false;
                };
                const cleanup = () => {
                  chip.remove();
                  handle.removeEventListener("pointermove", onMove);
                  handle.removeEventListener("pointerup", cleanup);
                  handle.removeEventListener("pointercancel", cleanup);
                  handle.removeEventListener("lostpointercapture", cleanup);
                };
                handle.addEventListener("pointermove", onMove);
                handle.addEventListener("pointerup", cleanup);
                handle.addEventListener("pointercancel", cleanup);
                handle.addEventListener("lostpointercapture", cleanup);
              }}
            />
          )}
        </div>
      ))}
    </div></>
  );
}
import { Rehearsal, visibleSlide } from "./rehearsal";
import { SlideRibbon, transitions } from "./slideRibbon";
import { Film, Presentation } from "lucide-react";
export function Slides({
  data,
  update: commit,
  idx,
  index,
  notice,
  movie,
  openFile,
  send,
}) {
  const [view, setView] = useState({
    timeline: false,
    sorter: false,
    outline: false,
    gray: false,
    guides: false,
    grid: false,
    manual: false,
  });
  const [cue, advance] = useState(0);
  const [speaker, setSpeaker] = useState(false);
  const update = (slides,history=true) =>
    commit(
      slides.map((a, i) => {
        const m = a.master || data[0].master;
        return m
          ? {
              ...a,
              master: {
                ...m,
                first: i === 0,
                number: m.number ? i + (m.start ?? 1) : 0,
              },
            }
          : a;
      }),history,
    );
  const master = { color: "#6781ab", footer: "", number: 0, ...data[0].master };
  const apply = (patch) =>
    update(data.map((a) => ({ ...a, master: { ...master, ...patch } })));
  let s = data[idx];
  const page = slideSize(s);
  const [practice, rehearse] = useState(false);
  const nextIndex = visibleSlide(data, idx + 1);
  const priorIndex = visibleSlide(data, idx - 1, -1);
  function begin(timed = false) {
    const first = visibleSlide(data, 0);
    if (first < 0)
      return notice("All slides are hidden. Unhide a slide to start.");
    if (timed) return rehearse(true);
    jump(first);
    play(true);
    document.documentElement.requestFullscreen?.().catch(() => {});
  }
  const playback = useMemo(() => ({ ...s, items: schedule(s.items) }), [s]);
  const [n, sel] = useState(-1),
    [show, play] = useState(false),
    [panel, toggle] = useState(true);
  const item = s.items[n];
  const range = selectionRange(s.items, n);
  const soundtrack = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const audio = soundtrack.current;
    if (!show || !audio || !s.transitionSound) return;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    const source = soundData(s.transitionSound);
    if (!source) return;
    audio.src = source;
    audio.loop = !!s.soundLoop;
    audio.play().catch((error) => {
      if (error.name !== "AbortError")
        notice("Transition sound could not play.");
    });
  }, [show, idx]);
  useEffect(() => {
    if (!show) return;
    const audio = soundtrack.current;
    return () => {
      audio?.pause();
      audio?.removeAttribute("src");
      audio?.load();
    };
  }, [show]);
  useEffect(() => {
    if (show && speaker) {
      const snapshot = (a) =>
        a && { ...a, items: a.items.map(({ video, ...item }) => item) };
      window.office?.presenter?.({
        idx,
        total: data.length,
        current: snapshot(s),
        next: snapshot(data[nextIndex]),
      });
    }
  }, [show, speaker, idx]);
  useEffect(() => {
    if (show && speaker)
      return () => {
        window.office?.presenter?.(null);
        setSpeaker(false);
      };
  }, [show, speaker]);
  useEffect(() => {
    if (!show && document.fullscreenElement) document.exitFullscreen();
  }, [show]);
  const change = (o) =>
    update(data.map((a, i) => (i === idx ? { ...a, ...o } : a)));
  const edit = (i, o) => change({ items: editMember(s.items, i, o) });
  const dragItem=(i,o,first)=>update(data.map((a,j)=>j===idx?{...a,items:editMember(s.items,i,o)}:a),first);
  function add(o) {
    const factor = Math.min(1, page.width / o.w, page.height / o.h);
    o = {
      ...o,
      w: o.w * factor,
      h: o.h * factor,
      x: Math.max(0, Math.min(o.x, page.width - o.w * factor)),
      y: Math.max(0, Math.min(o.y, page.height - o.h * factor)),
    };
    change({ items: [...s.items, o] });
    sel(s.items.length);
    toggle(true);
  }
  useEffect(() => {
    if (
      !show ||
      view.manual ||
      !Number.isFinite(s.advanceSeconds) ||
      s.advanceSeconds < 0.1 ||
      s.advanceSeconds > 3600
    )
      return;
    const timer = setTimeout(() => {
      if (nextIndex < 0) play(false);
      else jump(nextIndex);
    }, s.advanceSeconds * 1000);
    return () => clearTimeout(timer);
  }, [show, idx, s.advanceSeconds, nextIndex, view.manual]);
  function nextCue(mouse = false) {
    const next = playback.items
      .flatMap((it) => [it.cue || 0, followCue(it)])
      .filter((k) => k > cue)
      .sort((a, b) => a - b)[0];
    if (next) advance(next);
    else if (mouse && s.advanceClick === false) return;
    else if (nextIndex < 0) play(false);
    else jump(nextIndex);
  }
  useEffect(() => {
    if (!show) advance(0);
  }, [show]);
  function jump(i) {
    advance(0);
    index(i);
    sel(-1);
  }
  function insert(a) {
    let copy = [...data];
    if (!a.pageSize) {
      const scaled = resizeSlide({ ...a, artwork: undefined }, page);
      a = { ...scaled, artwork: a.artwork };
    }
    copy.splice(idx + 1, 0, a);
    update(copy);
    jump(idx + 1);
  }
  useEffect(() => {
    if (!show) return;
    function key(e) {
      if (e.key === "Escape") play(false);
      else if (["ArrowRight", " ", "Enter"].includes(e.key)) {
        e.preventDefault();
        nextCue();
      } else if (e.key === "ArrowLeft") {
        if (cue)
          advance(
            Math.max(
              0,
              ...playback.items
                .flatMap((i) => [i.cue || 0, followCue(i)])
                .filter((c) => c < cue),
            ),
          );
        else if (priorIndex >= 0) jump(priorIndex);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [show, idx, cue]);
  const photoPicker=usePhotoDrop(async(files,point)=>{
    const bounds=document.querySelector(".stage.slides .slide")?.getBoundingClientRect();
    const photos=await Promise.all(files.map(readPhoto));
    const additions=photos.map(({w,h,src,alt},i)=>{
      const k=Math.min(1,480/w,360/h,page.width/w,page.height/h);
      const x=point&&bounds?(point.x-bounds.left)*page.width/bounds.width-w*k/2:80;
      const y=point&&bounds?(point.y-bounds.top)*page.height/bounds.height-h*k/2:80;
      return {src,alt,w:w*k,h:h*k,x:Math.max(0,Math.min(page.width-w*k,x+i*24)),y:Math.max(0,Math.min(page.height-h*k,y+i*24))};
    });
    change({items:[...s.items,...additions]});sel(s.items.length);toggle(true);
  },notice);
  function photoSize(w,ratio){
    const width=Math.max(1,Math.min(w,page.width,page.height*ratio));
    return {w:width,h:width/ratio};
  }
  useEditorKeys(e=>{
    if(show||practice)return;
    const key=e.key.toLowerCase(),ctrl=e.ctrlKey||e.metaKey;
    if(e.key==="F5"){e.preventDefault();if(e.shiftKey)play(true);else begin();return}
    if((e.target as HTMLElement).closest("input,textarea,select,[contenteditable=true]"))return;
    if(ctrl&&key==="m"){e.preventDefault();insert(slide());return}
    if(!item)return;
    if(ctrl&&key==="d"){e.preventDefault();add({...structuredClone(item),x:item.x+16,y:item.y+16,groups:undefined});return}
    if(key==="delete"){e.preventDefault();change({items:s.items.filter((_,i)=>i!==n)});sel(-1);return}
    if(key.startsWith("arrow")){
      e.preventDefault();const step=e.shiftKey?10:1;
      edit(n,{x:item.x+step*((key==="arrowright"?1:0)-(key==="arrowleft"?1:0)),y:item.y+step*((key==="arrowdown"?1:0)-(key==="arrowup"?1:0))});
    }
  });
  const [ctxMenu, setCtxMenu] = useState<ContextState | null>(null);
  return (
    <>
      {photoPicker}
      <ContextMenu menu={ctxMenu} close={() => setCtxMenu(null)} />
      {item?.src&&!item.video&&!show&&!practice&&<PictureTools src={item.src}
        target={()=>document.querySelector(".stage.slides .item.marked img")}
        dismiss={()=>sel(-1)} remove={()=>{change({items:s.items.filter((_,i)=>i!==n)});sel(-1)}}
        resize={k=>edit(n,photoSize(item.w*k,item.w/item.h))}
        apply={(src,ratio)=>edit(n,{src,...photoSize(item.w,ratio)})}/>}
      <SlideRibbon
        begin={() => begin()}
        rehearse={() => begin(true)}
        timing={playback.items}
        {...{
          data,
          s,
          idx,
          insert,
          jump,
          edit,
          change,
          update,
          item,
          n,
          sel,
          add,
          openFile,
          send,
          panel,
          toggle,
          view,
          setView,
          notice,
          movie,
          master,
          apply,
        }}
        diagram={<Diagram insert={insert} />}
        image={
          <Pick
            onFiles={async ([f]) => {
              let src = await dataURL(f),
                img = await bitmap(src),
                k = Math.min(480 / img.width, 360 / img.height);
              add({ src, w: img.width * k, h: img.height * k, x: 80, y: 80 });
            }}
          >
            <ImagePlus />
            Image
          </Pick>
        }
        video={
          <Pick
            accept=".mp4"
            onFiles={async ([file]) => {
              try {
                const { src, video } = await importClip(file, true);
                const pic = await bitmap(src);
                const w = Math.min(420, (360 * pic.width) / pic.height);
                add({
                  src,
                  video,
                  x: page.width - w - 24,
                  y: 90,
                  w,
                  h: (w * pic.height) / pic.width,
                });
              } catch (e) {
                notice(e.message);
              }
            }}
          >
            <Film />
            Video
          </Pick>
        }
        presenter={
          window.office?.presenter && (
            <button
              onClick={() => {
                setSpeaker(true);
                play(true);
              }}
            >
              <Presentation />
              Presenter view
            </button>
          )
        }
        present={(windowed = false) => {
          play(true);
          if (!windowed)
            document.documentElement.requestFullscreen?.().catch(() => {});
        }}
      />
      <div
        className={
          "studio prStudio" +
          (view.sorter ? " prSorter" : "") +
          (view.gray ? " prGray" : "")
        }
      >
        <aside className="rail">
          {data.map((a, i) => (
            <button
              key={i}
              className={i === idx ? "chosen" : ""}
              data-hidden-slide={a.hidden || undefined}
              title={a.hidden ? "Hidden slide " + (i + 1) : undefined}
              draggable
              onDragStart={(e) =>
                e.dataTransfer.setData("application/omega-slide", String(i))
              }
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                let key = e.dataTransfer.getData("application/omega-slide");
                if (!key) return;
                let copy = [...data];
                copy.splice(i, 0, ...copy.splice(+key, 1));
                update(copy);
                jump(i);
              }}
              onClick={() => {
                jump(i);
                if (view.sorter) setView({ ...view, sorter: false });
              }}
            >
              <small>{i + 1}</small>
              {view.outline ? (
                <span>
                  {a.items
                    .filter((t) => t.text)
                    .map((t) => t.text)
                    .join("\n") || "Blank slide"}
                </span>
              ) : (
                <SlideView s={a} />
              )}
            </button>
          ))}
        </aside>
        <div
          onContextMenu={(e) => {
            if (show || practice) return;
            e.preventDefault();
            const elItem = (e.target as HTMLElement).closest(".item");
            const idxItem = elItem
              ? Array.from(
                  e.currentTarget.querySelectorAll(".slide > .item"),
                ).indexOf(elItem)
              : -1;
            const targetItem = idxItem >= 0 ? s.items[idxItem] : null;
            if (targetItem) {
              sel(idxItem);
              const isPic = !!targetItem.src && !targetItem.video;
              const isShape = !!targetItem.shape;
              const isText = !targetItem.src && !targetItem.video && !isShape;
              setCtxMenu({
                x: e.clientX,
                y: e.clientY,
                items: [
                  ...(isPic
                    ? [
                        {
                          label: "Picture Format…",
                          shortcut: "Ctrl+Alt+F",
                          run: () => {
                            sel(idxItem);
                            setTimeout(
                              () =>
                                window.dispatchEvent(
                                  new KeyboardEvent("keydown", {
                                    ctrlKey: true,
                                    altKey: true,
                                    code: "KeyF",
                                    key: "f",
                                  }),
                                ),
                              0,
                            );
                          },
                        },
                        { separator: true as const },
                      ]
                    : []),
                  ...(isText
                    ? [
                        {
                          label: targetItem.bold ? "Remove bold" : "Bold",
                          run: () => edit(idxItem, { bold: !targetItem.bold }),
                        },
                        {
                          label: "Align text center",
                          run: () => edit(idxItem, { align: "center" }),
                        },
                        { separator: true as const },
                      ]
                    : []),
                  {
                    label: "Center horizontally on slide",
                    run: () =>
                      change({
                        items: applyAlignment(
                          s.items,
                          [idxItem],
                          "hcenter",
                          "slide",
                          page.width,
                          page.height,
                        ),
                      }),
                  },
                  {
                    label: "Center vertically on slide",
                    run: () =>
                      change({
                        items: applyAlignment(
                          s.items,
                          [idxItem],
                          "vcenter",
                          "slide",
                          page.width,
                          page.height,
                        ),
                      }),
                  },
                  {
                    label: "Snap to 16px grid",
                    run: () =>
                      change({
                        items: applyAlignment(
                          s.items,
                          [idxItem],
                          "snap",
                          "slide",
                          page.width,
                          page.height,
                        ),
                      }),
                  },
                  { separator: true },
                  {
                    label: "Duplicate",
                    shortcut: "Ctrl+D",
                    run: () =>
                      add({
                        ...structuredClone(targetItem),
                        x: targetItem.x + 16,
                        y: targetItem.y + 16,
                        groups: undefined,
                      }),
                  },
                  {
                    label: "Bring to front",
                    disabled: idxItem === s.items.length - 1,
                    run: () => {
                      const next = s.items.slice();
                      const [moved] = next.splice(idxItem, 1);
                      next.push(moved);
                      change({ items: next });
                      sel(next.length - 1);
                    },
                  },
                  {
                    label: "Send to back",
                    disabled: idxItem === 0,
                    run: () => {
                      const next = s.items.slice();
                      const [moved] = next.splice(idxItem, 1);
                      next.unshift(moved);
                      change({ items: next });
                      sel(0);
                    },
                  },
                  { separator: true },
                  {
                    label: "Delete",
                    shortcut: "Del",
                    danger: true,
                    run: () => {
                      change({
                        items: s.items.filter((_, i) => i !== idxItem),
                      });
                      sel(-1);
                    },
                  },
                ],
              });
              return;
            }
            const allIdx = s.items.map((_, i) => i);
            setCtxMenu({
              x: e.clientX,
              y: e.clientY,
              items: [
                {
                  label: "New slide",
                  shortcut: "Ctrl+M",
                  run: () => insert(slide()),
                },
                {
                  label: "Add text box",
                  run: () =>
                    add({
                      text: "Text",
                      x: 120,
                      y: 120,
                      w: 280,
                      h: 64,
                      size: 24,
                      color: "#111827",
                      align: "left",
                    }),
                },
                {
                  label: "Insert picture…",
                  shortcut: "Ctrl+Alt+I",
                  run: () =>
                    window.dispatchEvent(
                      new KeyboardEvent("keydown", {
                        ctrlKey: true,
                        altKey: true,
                        code: "KeyI",
                        key: "i",
                      }),
                    ),
                },
                ...(allIdx.length >= 2
                  ? [
                      { separator: true as const },
                      {
                        label: "Snap all to 16px grid",
                        run: () =>
                          change({
                            items: applyAlignment(
                              s.items,
                              allIdx,
                              "snap",
                              "slide",
                              page.width,
                              page.height,
                            ),
                          }),
                      },
                    ]
                  : []),
                ...(allIdx.length >= 3
                  ? [
                      {
                        label: "Distribute all horizontally",
                        run: () =>
                          change({
                            items: applyAlignment(
                              s.items,
                              allIdx,
                              "distH",
                              "slide",
                              page.width,
                              page.height,
                            ),
                          }),
                      },
                    ]
                  : []),
                { separator: true },
                {
                  label: "Present from start",
                  shortcut: "F5",
                  run: () => begin(),
                },
              ],
            });
          }}
          className={
            "stage slides" +
            (view.grid ? " prGrid" : "") +
            (view.guides ? " prGuides" : "")
          }
          onDoubleClick={() => {
            if (n < 0 || !item?.text) return;
            toggle(true);
            requestAnimationFrame(() =>
              document
                .querySelector<HTMLTextAreaElement>('[aria-label="Slide text"]')
                ?.select(),
            );
          }}
        >
          <SlideView s={s} selected={n} select={sel} move={dragItem} />
        </div>
        {panel && (
          <aside className="panel">
            {view.timeline && (
              <AnimationPane items={playback.items} selected={n} select={sel} />
            )}
            <h3>Design</h3>
            <label>
              Transition
              <select
                aria-label="Transition"
                value={s.transition ?? "Fade"}
                onChange={(e) =>
                  change({
                    transition: e.target.value,
                    transitionOption: undefined,
                  })
                }
              >
                {transitions.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label>
              Seconds
              <input
                aria-label="Transition seconds"
                type="number"
                min=".1"
                max="10"
                step=".1"
                value={s.speed ?? 0.8}
                onChange={(e) =>
                  change({
                    speed: Math.min(10, Math.max(0.1, +e.target.value)),
                  })
                }
              />
            </label>
            <label>
              Advance after (seconds)
              <input
                type="number"
                aria-label="Advance after seconds"
                min={0}
                max={3600}
                step={0.1}
                value={s.advanceSeconds ?? 0}
                onChange={(e) =>
                  change({
                    advanceSeconds: Math.min(
                      3600,
                      Math.max(0, +e.target.value),
                    ),
                  })
                }
              />
            </label>
            <small>
              0 disables automatic advance. Arrow keys always navigate.
            </small>
            <button
              onClick={() =>
                update(
                  data.map((a) => ({
                    ...a,
                    transition: s.transition || "Fade",
                    transitionOption: s.transitionOption,
                    transitionSound: s.transitionSound,
                    soundLoop: !!s.soundLoop,
                    speed: s.speed ?? 0.8,
                    advanceSeconds: s.advanceSeconds || 0,
                    advanceClick: s.advanceClick !== false,
                  })),
                )
              }
            >
              Apply timing and transition to all
            </button>
            <textarea
              aria-label="Speaker notes"
              placeholder="Speaker notes"
              value={s.notes ?? ""}
              onChange={(e) => change({ notes: e.target.value })}
            />
            <AlignDistributePanel
              items={s.items}
              selected={n}
              pageW={page.width}
              pageH={page.height}
              onApply={(items, summary) => {
                change({ items });
                notice(summary);
              }}
            />
            <AnimationTimeline
              items={s.items}
              selected={n}
              onSelect={(i) => sel(i)}
            />
            <SlideThemesStrip
              onApply={(theme) => {
                update(applyThemeToDeck(data, theme));
                notice(`Applied ${theme.name} theme to all slides`);
              }}
            />
            <label>
              Background
              <input
                type="color"
                aria-label="Slide background"
                value={s.bg.startsWith("#") ? s.bg : "#ffffff"}
                onChange={(e) => change({ bg: e.target.value })}
              />
            </label>
            <Pick onFiles={async ([f]) => change({ bg: await dataURL(f) })}>
              <ImagePlus />
              Set background
            </Pick>
            <details>
              <summary>Slide master</summary>
              {s.artwork?.length > 0 && (
                <>
                  <label>
                    <input
                      type="checkbox"
                      checked={!!s.hideArtwork}
                      onChange={(e) =>
                        change({ hideArtwork: e.target.checked })
                      }
                    />
                    Hide inherited artwork
                  </label>
                  <button
                    disabled={!!s.hideArtwork}
                    onClick={() => {
                      const first = s.items[0];
                      const objects = [...s.items];
                      if (
                        ["With Previous", "After Previous"].includes(
                          first?.startMode,
                        )
                      )
                        objects[0] = { ...first, startMode: "Manual", cue: 0 };
                      change({
                        items: [...structuredClone(s.artwork), ...objects],
                        artwork: undefined,
                        hideArtwork: undefined,
                      });
                      sel(-1);
                    }}
                  >
                    Make artwork editable
                  </button>
                  <small>
                    Applies to this slide only. Use Undo to restore the
                    inherited layer.
                  </small>
                </>
              )}
              <label>
                Deck footer
                <input
                  value={master.footer}
                  onChange={(e) => apply({ footer: e.target.value })}
                />
              </label>
              <label>
                Footer colour
                <input
                  type="color"
                  value={master.color}
                  onChange={(e) => apply({ color: e.target.value })}
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={!!master.number}
                  onChange={(e) => apply({ number: +e.target.checked })}
                />
                Slide numbers
              </label>
              <label>
                Start numbering at
                <input
                  type="number"
                  min="1"
                  max="9999"
                  value={master.start ?? 1}
                  onChange={(e) =>
                    apply({
                      start: Math.min(
                        9999,
                        Math.max(1, Math.trunc(+e.target.value)),
                      ),
                    })
                  }
                />
              </label>
              <label>
                Footer font
                <select
                  aria-label="Footer font"
                  value={master.font || "Arial"}
                  onChange={(e) => apply({ font: e.target.value })}
                >
                  {[
                    "Arial",
                    "Georgia",
                    "Calibri",
                    "Verdana",
                    "Times New Roman",
                  ].map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
              <label>
                Footer size
                <input
                  type="number"
                  min="8"
                  max="24"
                  value={master.size ?? 16}
                  onChange={(e) =>
                    apply({ size: Math.min(24, Math.max(8, +e.target.value)) })
                  }
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={!!master.hideFirst}
                  onChange={(e) => apply({ hideFirst: e.target.checked })}
                />
                Hide footer and number on first slide
              </label>
              <button
                onClick={() =>
                  update(
                    data.map((a) => ({
                      ...a,
                      bg: s.bg,
                      master: { ...master, background: s.bg },
                    })),
                  )
                }
              >
                Use this background on all slides
              </button>
            </details>
            <SlideDimensions
              key={page.width + "x" + page.height}
              data={data}
              update={update}
            />
            {item && (
              <>
                <h3>Arrange object</h3>
                {item.groups?.length > 0 && (
                  <small>
                    {range.end - range.start} grouped · Drag to move together.
                    Formatting applies to the selected object.
                  </small>
                )}
                <div className="row" style={{ flexWrap: "wrap" }}>
                  <button
                    disabled={range.start === 0}
                    onClick={() =>
                      change({ items: groupAdjacent(s.items, n, -1) })
                    }
                  >
                    Group with previous
                  </button>
                  <button
                    disabled={range.end === s.items.length}
                    onClick={() =>
                      change({ items: groupAdjacent(s.items, n, 1) })
                    }
                  >
                    Group with next
                  </button>
                  <button
                    disabled={!item.groups?.length}
                    onClick={() => change({ items: ungroup(s.items, n) })}
                  >
                    Ungroup
                  </button>
                </div>
                <div className="row" style={{ flexWrap: "wrap" }}>
                  {["Left", "Center", "Right", "Top", "Middle", "Bottom"].map(
                    (label, i) => (
                      <button
                        key={label}
                        title={"Align " + label.toLowerCase()}
                        onClick={() =>
                          edit(
                            n,
                            i < 3
                              ? { x: ((page.width - item.w) * i) / 2 }
                              : { y: ((page.height - item.h) * (i - 3)) / 2 },
                          )
                        }
                      >
                        {label}
                      </button>
                    ),
                  )}
                </div>
                <div className="row">
                  {["Send to back", "Bring to front"].map((label, i) => (
                    <button
                      key={label}
                      onClick={() => {
                        const items = [...s.items];
                        const block = items.splice(
                          range.start,
                          range.end - range.start,
                        );
                        const target = i ? items.length : 0;
                        items.splice(target, 0, ...block);
                        change({ items });
                        sel(target + n - range.start);
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <label>
                  Rotation (°)
                  <input
                    type="number"
                    step="any"
                    aria-label="Object rotation"
                    value={item.rotate ?? 0}
                    onChange={(e) => edit(n, { rotate: +e.target.value % 360 })}
                  />
                </label>
                <div className="row" style={{ flexWrap: "wrap" }}>
                  <button
                    onClick={() =>
                      edit(n, { rotate: ((item.rotate || 0) + 90) % 360 })
                    }
                  >
                    Rotate 90°
                  </button>
                  <button
                    aria-pressed={!!item.flipH}
                    onClick={() => edit(n, { flipH: !item.flipH })}
                  >
                    Flip horizontal
                  </button>
                  <button
                    aria-pressed={!!item.flipV}
                    onClick={() => edit(n, { flipV: !item.flipV })}
                  >
                    Flip vertical
                  </button>
                  <button
                    onClick={() =>
                      edit(n, { rotate: 0, flipH: false, flipV: false })
                    }
                  >
                    Reset orientation
                  </button>
                </div>
                <h3>Animation</h3>
                <Timing resolved={playback.items[n]} {...{ item, n, edit }} />
                <label>
                  Entrance
                  <select
                    aria-label="Entrance"
                    value={item.enter ?? "None"}
                    onChange={(e) => edit(n, { enter: e.target.value })}
                  >
                    {entrances.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                {["delay", "duration"].map((k, i) => (
                  <label key={k}>
                    {i ? "Duration (s)" : "Delay (s)"}
                    <input
                      type="number"
                      min="0"
                      step=".1"
                      value={item[k] ?? (i ? 0.65 : 0)}
                      onChange={(e) =>
                        edit(n, { [k]: Math.max(0, +e.target.value) })
                      }
                    />
                  </label>
                ))}
                <h3>Selection</h3>
                {!item.src && !item.shape && (
                  <textarea
                    aria-label="Slide text"
                    value={item.text}
                    onChange={(e) => edit(n, { text: e.target.value })}
                  />
                )}
                {!item.src && (
                  <label>
                    Colour
                    <input
                      type="color"
                      value={item.color === "white" ? "#ffffff" : item.color}
                      onChange={(e) => edit(n, { color: e.target.value })}
                    />
                  </label>
                )}
                {["size", "w", "h", "x", "y"].map(
                  (k, i) =>
                    item[k] != null &&
                    (k !== "size" || !item.shape) && (
                      <label key={k}>
                        {["Font size", "Width", "Height", "Left", "Top"][i]}
                        <input
                          type="number"
                          value={Math.round(item[k])}
                          onChange={(e) => edit(n, { [k]: +e.target.value })}
                        />
                      </label>
                    ),
                )}
                <button
                  onClick={() => {
                    change({ items: s.items.filter((_, i) => i !== n) });
                    sel(-1);
                  }}
                >
                  <Trash2 />
                  Remove object
                </button>
              </>
            )}
          </aside>
        )}
      </div>
      <style>{`@page deck { size: ${page.width}pt ${page.height}pt; margin: 0; }`}</style>
      <div className="printdeck">
        {data.map((a, i) => (
          <SlideView key={i} s={a} />
        ))}
      </div>
      {practice && (
        <Rehearsal
          deck={data}
          Stage={SlideView}
          close={() => rehearse(false)}
          save={(slides) => {
            update(slides);
            setView({ ...view, manual: false });
            rehearse(false);
            notice("Rehearsal timings saved");
          }}
        />
      )}
      {show && (
        <div className="present" onClick={() => nextCue(true)}>
          <audio ref={soundtrack} hidden />
          <SlideView
            key={idx}
            s={playback}
            cue={cue}
            motion
            previous={data[priorIndex]}
          />
          <button
            onClick={(e) => {
              e.stopPropagation();
              play(false);
              if (document.fullscreenElement) document.exitFullscreen();
            }}
          >
            <X />
          </button>
        </div>
      )}
    </>
  );
}
