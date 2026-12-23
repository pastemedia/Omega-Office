import {HelpButton,ShortcutHelp} from "./pictureFormat";
import { historyEntry, restoreHistory } from "./cellHistory";
import { LibraryBackup } from "./backupDialog";
import { starters } from "./templates";
import { TemplateDialog } from "./templateDialog";
import { checkpoint, useLocalSaves } from "./localSaves";
import { PdfPages } from "./pdfPages";
import { Reader } from "./reading";
import { ImportModel } from "./modelImport";
import { Preserve, ModelCopy } from "./preserve";
import { Versions } from "./versions";
import { History, AlertTriangle, RotateCw } from "lucide-react";
import { Chart, series } from "./charts";
import { grid, calculate } from "./files";
import React, { useEffect, useState, useRef, useMemo } from "react";
import { createRoot } from "react-dom/client";
import {
  House,
  Clock3,
  Star,
  PanelsTopLeft,
  Settings2,
  Search,
  LayoutGrid,
  List,
  Plus,
  FolderOpen,
  ArrowLeft,
  Download,
  Undo2,
  Redo2,
  Trash2,
  X,
  Check,
  Monitor,
  Sun,
  Moon,
  ChevronRight,
  Play,
  Files,
  HardDrive,
  Copy,
} from "lucide-react";
import {
  apps,
  nouns,
  colors,
  project,
  examples,
  library,
  uid,
  scene,
  renderSlide,
  textBox,
  sheet,
  clean,
} from "./model";
import { openFile, output } from "./files";
import { Writer, Sheets, Slides, SlideView } from "./editors";
import Video from "./video";
import "./style.css";
const Icon = ({ i = -1, size = 24 }) => (
  <img
    width={size}
    height={size}
    className="icon"
    src={"./icons/" + (apps[i] || "Office") + ".svg"}
  />
);
const sample = examples();
const templates = [
  ...starters,
  project(0, "Project brief", {
    margin: 80,
    html: '<p style="color:#11695e;letter-spacing:3px">PLANNING  /  01</p><h1 style="font:48px Georgia">Project brief</h1><hr><h2>Objective</h2><p>Describe the result and who will use it.</p><h2>Scope and milestones</h2><ol><li>Discovery</li><li>Production</li><li>Delivery</li></ol><h2>Approval</h2><p>Owner ____________________  Date __________</p>',
  }),
  project(1, "Cash flow forecast", [
    {
      ...sheet("Forecast"),
      widths: [22, 18, 18, 18, 18],
      cells: {
        ...Object.fromEntries(
          ["Month", "Opening", "Receipts", "Payments", "Closing"].map(
            (v, j) => ["ABCDE"[j] + "1", v],
          ),
        ),
        ...Object.fromEntries(
          Array.from({ length: 12 }, (_, j) => {
            const row = j + 2;
            return [
              [
                "A" + row,
                new Date(2026, j, 1).toLocaleString("en", { month: "long" }),
              ],
              ["B" + row, j ? "=E" + (row - 1) : 0],
              ["C" + row, 0],
              ["D" + row, 0],
              ["E" + row, "=B" + row + "+C" + row + "-D" + row],
            ];
          }).flat(),
        ),
      },
      styles: Object.fromEntries(
        Array.from("ABCDE", (k) => [
          k + "1",
          { fontWeight: "bold", background: "#15634f", color: "#ffffff" },
        ]),
      ),
    },
  ]),
  project(
    2,
    "Quarterly review",
    ["Quarterly review", "Performance", "Priorities", "Decisions"].map(
      (title, i) => ({
        bg: i % 2 ? "#103b47" : "#f4efe5",
        transition: "Split",
        items: [
          textBox(
            "QUARTERLY  /  0" + (i + 1),
            56,
            54,
            18,
            i % 2 ? "#85d4cf" : "#12665f",
          ),
          textBox(title, 54, 180, 64, i % 2 ? "#ffffff" : "#103b47"),
          textBox(
            [
              "Business update",
              "Results against targets",
              "Goals for next quarter",
              "Owners and deadlines",
            ][i],
            56,
            292,
            28,
            i % 2 ? "#c2ddd9" : "#497071",
          ),
        ],
      }),
    ),
  ),
];
function Preview({ p }) {
  const d = p.data;
  const [hover, setHover] = useState(false),
    [page, flip] = useState(0);
  const rows = useMemo(
    () => (p.type === 1 && templates.includes(p) ? calculate(d)[0] : null),
    [p],
  );
  const count = p.type === 2 ? d.length : p.type === 3 ? d.scenes.length : 0;
  useEffect(() => {
    if (!hover || count < 2) return;
    const timer = setInterval(() => flip((i) => (i + 1) % count), 2200);
    return () => clearInterval(timer);
  }, [hover, count]);
  const current = hover && page < count ? page : 0;
  return (
    <div
      className="preview"
      onMouseEnter={() =>
        setHover(!matchMedia("(prefers-reduced-motion: reduce)").matches)
      }
      onMouseLeave={() => {
        setHover(false);
        flip(0);
      }}
    >
      {!p.type ? (
        <div
          className="paperpreview"
          dangerouslySetInnerHTML={{ __html: clean(d.html) }}
        />
      ) : p.type === 1 ? (
        <div className={rows ? "sheetpreview sampleSheet" : "sheetpreview"}>
          <h3>{p.name}</h3>
          <table>
            <tbody>
              {Array.from({ length: 6 }, (_, r) => (
                <tr key={r}>
                  {(rows
                    ? Array.from("ABCDE".slice(0, d[0].widths.length))
                    : ["A", "B", "C"]
                  ).map((c, i) => (
                    <td key={c}>
                      {rows
                        ? String(rows[r]?.[i] ?? "")
                        : d[0].cells[c + (r + 1)]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {d[0].chart && (
            <Chart kind={d[0].chart} rows={series(d[0], grid(d[0]))} />
          )}
        </div>
      ) : p.type === 2 ? (
        <SlideView key={current} s={d[current]} />
      ) : (
        <>
          {d.scenes[0] ? (
            <>
              <img
                className="cover"
                key={current}
                src={d.scenes[current].src}
              />
              <strong>{d.scenes[current].caption}</strong>
              <span className="duration">
                <Play size={10} fill="white" />{" "}
                {d.scenes.reduce((a, s) => a + s.duration, 0)}s
              </span>
            </>
          ) : (
            <Icon i={3} size={52} />
          )}
        </>
      )}
    </div>
  );
}
class Guard extends React.Component<any, any> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div className="empty">Could not display this project.</div>
    ) : (
      this.props.children
    );
  }
}
function App() {
  const [docs, setDocs] = useState<any[]>([]),
    [tabs, setTabs] = useState<string[]>([]),
    [active, activate] = useState(""),
    [section, nav] = useState("Home"),
    [q, query] = useState(""),
    [layout, view] = useState(false),
    [settings, show] = useState(false),
    [theme, mode] = useState(localStorage.theme || "system"),
    [size, resize] = useState(224),
    [idx, index] = useState(0),
    [msg, notice] = useState(""),
    [exporting, menu] = useState(false);
  const past = useRef<any[]>([]),
    future = useRef<any[]>([]),
    file = useRef<HTMLInputElement>(null);
  const [personal, setPersonal] = useState<any[]>([]);
  const [shortcuts,help]=useState(false);
  const [naming, setNaming] = useState(false);
  const [category, chooseCategory] = useState(-1);
  const p = docs.find((d) => d.id === active);
  const [release, setRelease] = useState("");
  const [staged, stage] = useState("");
  const [autoCheck, enableChecks] = useState(localStorage.autoCheck === "yes");
  const [autoFetch, enableFetch] = useState(localStorage.autoFetch === "yes");
  async function prepareRelease(tag) {
    try {
      if (await window.office.prepareRelease(tag)) {
        stage(tag);
        notice("Verified update ready in Settings");
      } else
        notice("No eligible Windows installer. View the release for details.");
    } catch {
      notice(
        "Could not verify the update. Automatic downloads require a signed build and matching signed installer.",
      );
    }
  }
  async function checkUpdates(manual = false) {
    try {
      const latest = await window.office.checkRelease();
      setRelease(latest);
      if (
        latest &&
        localStorage.autoFetch === "yes" &&
        localStorage.autoCheck === "yes"
      )
        void prepareRelease(latest);
      if (latest)
        notice("Omega Office " + latest + " is available in Settings");
      else if (manual) notice("No newer stable release published");
    } catch {
      if (manual) notice("Could not reach GitHub releases");
    }
  }
  useEffect(() => {
    if (window.office && localStorage.autoCheck === "yes") checkUpdates();
  }, []);
  useEffect(() => {
    library("getAll")
      .then((all) => {
        if (!all.length && !localStorage.initialized) {
          all = sample;
          all.forEach((d) => save(d));
          localStorage.initialized = "1";
        }
        setPersonal(
          all.filter((d) => d.reusable).sort((a, b) => b.time - a.time),
        );
        setDocs(all.filter((d) => !d.reusable));
      })
      .catch((e) => notice(String(e)));
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.theme = theme;
  }, [theme]);
  useEffect(() => {
    if (msg) {
      const timer = setTimeout(() => notice(""), 6000);
      return () => clearTimeout(timer);
    }
  }, [msg]);
  const modelFiles = useRef(new Map<string, { file: File; sheets: any[] }>());
  const [copyId, setCopyId] = useState("");
  const savedAt = useRef(new Map<string, number>());
  const [historyOpen, historyMode] = useState(false);
  const { save, forget, pending } = useLocalSaves(notice);
  const failed = docs.filter((d) => pending.get(d.id)?.failed);
  async function restore() {
    try {
      const result = await checkpoint(p);
      if (!result) return notice("No previous checkpoint for this project");
      const old = result.doc;
      if (result.earlier)
        notice(
          "Latest checkpoint unavailable. Opened the earlier copy from " +
            new Date(old.time).toLocaleString() +
            ".",
        );
      open({
        ...old,
        id: uid(),
        time: Date.now(),
        name: old.name + " recovered",
      });
    } catch (e) {
      notice(String(e));
    }
  }
  function put(d) {
    setDocs((old) => [d, ...old.filter((a) => a.id !== d.id)]);
    save(d);
  }
  function select(id = "") {
    historyMode(false);
    setCopyId("");
    activate(id);
    index(0);
    menu(false);
    past.current = [];
    future.current = [];
    if (id) setTabs((t) => (t.includes(id) ? t : [...t, id]));
  }
  function open(d) {
    put({ ...d, time: Date.now() });
    select(d.id);
  }
  function change(data, history = true) {
    if (Date.now() - (savedAt.current.get(p.id) ?? 0) > 60000) {
      savedAt.current.set(p.id, Date.now());
      library("snapshot", p).catch(() => {
        savedAt.current.delete(p.id);
        notice("Could not create a recovery checkpoint");
      });
    }
    if (history) {
      past.current = [...past.current.slice(-39), historyEntry(p.type, p.data, data)];
      future.current = [];
    }
    put({ ...p, data, time: Date.now() });
  }
  function step(back = true) {
    let [a, b] = back
      ? [past.current, future.current]
      : [future.current, past.current];
    if (a.length) {
      const restored = restoreHistory(a.pop(), p.data);
      b.push(historyEntry(p.type, p.data, restored.data));
      change(restored.data, false);
      index(restored.index);
    }
  }
  async function load(files) {
    try {
      for (const f of files) {
        let original: File;
        const doc = await openFile(f, (file) => {
          original = file;
        });
        if (original)
          modelFiles.current.set(doc.id, {
            file: original,
            sheets: doc.data.map((s) => ({
              name: s.name,
              cells: { ...s.cells },
            })),
          });
        open(doc);
      }
    } catch (e) {
      notice(String(e));
    }
  }
  useEffect(() => {
    const handlePayload = (payload: any) => {
      if (!payload?.name || !payload?.bytes) return;
      load([new File([payload.bytes], payload.name)]);
    };
    window.office?.takePendingFile?.().then(handlePayload).catch(() => {});
    const onExternal = (e: Event) =>
      handlePayload((e as CustomEvent).detail);
    window.addEventListener("omegaOpenFile", onExternal);
    return () => window.removeEventListener("omegaOpenFile", onExternal);
  }, []);
  function go(name) {
    chooseCategory(-1);
    nav(name);
    select();
    query("");
  }
  const makeMovie = async (recording?: any, length = 0) => {
    try {
      open(
        project(3, p.name + " Movie", {
          ratio: "16:9",
          ...(recording?.narration ? recording : {}),
          scenes: recording?.clip
            ? [recording.clip]
            : await Promise.all(
                p.data.map(async (s) => ({
                  ...scene(await renderSlide(s, true), "Static"),
                  duration: recording?.narration
                    ? Math.max(0.25, length / p.data.length)
                    : s.advanceSeconds || 5,
                })),
              ),
        }),
      );
    } catch (e) {
      notice(String(e));
    }
  };
  async function send(ext, withReports: boolean | "pivots" = false) {
    menu(false);
    if (p?.type === 0 && ["docx", "odt", "rtf", "epub"].includes(ext)) {
      const risks = [...(p.data.warnings || [])];
      if (ext === "rtf" || ext === "odt")
        risks.push(
          "Only basic text and structure will be exported. Pictures and advanced formatting will be omitted.",
        );
      if (ext === "epub")
        risks.push(
          "Reflowable book export changes page layout. Use PNG or JPEG images.",
        );
      if (p.data.baseline != null)
        risks.push(
          "Review history will be omitted. The current text will be exported.",
        );
      if (ext !== "docx" && p.data.html.includes("data-comment"))
        risks.push("Review comments will be omitted.");
      if (
        risks.length &&
        !window.confirm(risks.join("\n") + "\n\nExport a copy?")
      )
        return;
    }
    try {
      if (
        p.type === 1 &&
        modelFiles.current.has(p.id) &&
        ["xlsx", "ods"].includes(ext) &&
        !window.confirm(
          "This export omits the Power Pivot model and any macros. To retain them for supported value edits, cancel and choose Power Pivot copy. Continue without the model?",
        )
      )
        return;
      if (
        p.type === 1 &&
        ["xlsx", "ods"].includes(ext) &&
        p.data.some((s) => s.visuals?.length) &&
        !window.confirm(
          "Floating charts are saved in Omega projects only. Export a workbook copy without them?",
        )
      )
        return;
      await output(p, ext, idx, withReports);
    } catch (e) {
      notice(String(e));
    }
  }
  useEffect(() => {
    function keys(e) {
      if (naming||e.isComposing||e.defaultPrevented||document.querySelector("dialog[open],.present")) return;
      if (e.key === "Escape") {
        historyMode(false);
        show(false);
        menu(false);
      }
      if(historyOpen)return;
      if(e.key==="F1"&&p){e.preventDefault();help(true);return}
      if(!(e.ctrlKey||e.metaKey)||e.altKey)return;
      const k=e.key.toLowerCase();
      if(k==="o"){e.preventDefault();file.current?.click();return}
      if(k==="n"){e.preventDefault();open(project(p?.type??0));return}
      if(!p)return;
      if(k==="p"&&p.type!==3){e.preventDefault();window.print();return}
      if(k==="s"){e.preventDefault();if(e.shiftKey)menu(true);else send("omega");return}
      if(["z","y"].includes(k)&&!e.target.closest("input,textarea,[contenteditable=true]")){
        e.preventDefault();
        step(k==="z"&&!e.shiftKey);
      }
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  const isTemplate = section === "Templates",
    kind = apps.indexOf(section);
  const list = (
    isTemplate
      ? [...personal, ...templates].filter((t) =>
          category === 4 ? t.reusable : category < 0 || t.type === category,
        )
      : docs
          .filter((d) =>
            kind >= 0 ? kind === d.type : section !== "Favourites" || d.star,
          )
          .sort((a, b) => b.time - a.time)
  ).filter((d) =>
    (d.name + " " + apps[d.type]).toLowerCase().includes(q.toLowerCase()),
  );
  function cards(items, temp = false) {
    return (
      <div
        className={"cards " + (layout ? "list" : "")}
        style={{ "--size": size + "px" } as any}
      >
        {items.map((d) => (
          <article key={d.id}>
            <button
              className="card"
              onClick={() =>
                open(
                  temp ? project(d.type, d.name, structuredClone(d.data)) : d,
                )
              }
            >
              <Guard>
                <Preview p={d} />
              </Guard>
              <div className="meta">
                <Icon i={d.type} size={30} />
                <div>
                  <b>{d.name || "Untitled"}</b>
                  <small>
                    {apps[d.type]}
                    {temp && d.reusable && " · Personal"}
                    {temp && d.type === 2 && " · " + d.data.length + " slides"}
                    {temp &&
                      d.type === 3 &&
                      " · " + d.data.scenes.length + " scenes"}
                    {!temp &&
                      " · " +
                        (Date.now() - d.time < 60000
                          ? "Just now"
                          : new Date(d.time).toLocaleDateString())}
                  </small>
                </div>
              </div>
            </button>
            {temp && d.reusable && (
              <div className="actions">
                <button
                  title="Delete template"
                  onClick={async () => {
                    if (
                      !confirm(
                        "Delete the template “" +
                          d.name +
                          "”? Projects made from it will stay unchanged.",
                      )
                    )
                      return;
                    try {
                      await library("delete", d.id);
                      setPersonal((old) => old.filter((t) => t.id !== d.id));
                    } catch {
                      notice("Could not delete the template.");
                    }
                  }}
                >
                  <Trash2 />
                </button>
              </div>
            )}
            {!temp && (
              <div className="actions">
                <button
                  title="Favourite"
                  className={d.star ? "liked" : ""}
                  onClick={() => put({ ...d, star: !d.star })}
                >
                  <Star size={16} fill={d.star ? "currentColor" : "none"} />
                </button>
                <button
                  title="Duplicate"
                  onClick={() =>
                    put({
                      ...d,
                      id: uid(),
                      name: d.name + " copy",
                      time: Date.now(),
                    })
                  }
                >
                  <Copy size={16} />
                </button>
                <button
                  title="Delete"
                  onClick={async () => {
                    if (
                      confirm(
                        "Delete " +
                          d.name +
                          " and its saved versions from this device?",
                      )
                    ) {
                      try {
                        const attempt = pending.get(d.id);
                        await library("delete", d.id);
                        if (pending.get(d.id) !== attempt && pending.has(d.id))
                          return;
                        modelFiles.current.delete(d.id);
                        forget(d.id);
                        setDocs((old) =>
                          old.filter((x) => x.id !== d.id || x !== d),
                        );
                        setTabs((old) => old.filter((id) => id !== d.id));
                      } catch {
                        notice(
                          "Delete failed. The project is still in your library.",
                        );
                      }
                    }
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            )}
          </article>
        ))}
      </div>
    );
  }
  const Editor: any = p && [Writer, Sheets, Slides, Video][p.type];
  return (
    <main
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (e.dataTransfer.files.length) load(e.dataTransfer.files);
      }}
    >
      <input
        type="file"
        hidden
        multiple
        ref={file}
        accept=".omega,.docx,.odt,.rtf,.doc,.xlsx,.xls,.xlsm,.ods,.json,.pptx,.csv,.txt,image/*"
        onChange={(e) => {
          load([...e.target.files!]);
          e.target.value = "";
        }}
      />
      {!p && (
        <aside className="sidebar">
          <h2>
            <Icon size={39} />
            Omega Office
          </h2>
          {["Home", "Recent", "Favourites", "Templates"].map((n, i) => {
            const I = [House, Clock3, Star, PanelsTopLeft][i];
            return (
              <button
                key={n}
                className={section === n ? "chosen" : ""}
                onClick={() => go(n)}
              >
                <I />
                {n}
              </button>
            );
          })}
          <label>Applications</label>
          {apps.map((n, i) => (
            <button
              key={n}
              className={section === n ? "chosen" : ""}
              onClick={() => go(n)}
            >
              <Icon i={i} />
              {n}
            </button>
          ))}
          <div style={{ flex: 1 }} />
          <LibraryBackup docs={docs} personal={personal} notice={notice} commit={copies=>{
            setDocs(old=>[...copies.filter(d=>!d.reusable),...old]);
            setPersonal(old=>[...copies.filter(d=>d.reusable),...old]);
            go("Recent");
          }} />
          <PdfPages notice={notice} />
          <ImportModel open={open} notice={notice} />
          {(window as any).office?.officeOriginal && (
            <button
              title="Choose a local file for full VBA, Power Pivot, Excel calculation or Word pagination in installed Office"
              onClick={async () => {
                try {
                  const result = await (window as any).office.officeOriginal();
                  if (result) notice(result);
                } catch {
                  notice(
                    "Could not launch Microsoft Office. Check the desktop installation.",
                  );
                }
              }}
            >
              <Files />
              Open in Microsoft Office
            </button>
          )}
          <button onClick={() => show(true)}>
            <Settings2 />
            Settings
          </button>
          <small>
            <HardDrive size={17} />
            Stored on this device
          </small>
        </aside>
      )}
      <section className="workspace">
        {tabs.length > 0 && (
          <div className="tabs">
            <button onClick={() => go("Home")} title="Home">
              <House />
            </button>
            {tabs.map((id) => {
              let t = docs.find((d) => d.id === id);
              return (
                t && (
                  <div key={id} className={active === id ? "current" : ""}>
                    <button onClick={() => select(id)}>
                      <Icon size={19} i={t.type} />
                      {pending.get(id)?.failed && (
                        <AlertTriangle size={15} aria-label="Unsaved changes" />
                      )}
                      {t.name || "Untitled"}
                    </button>
                    <button
                      title="Close tab"
                      onClick={() => {
                        modelFiles.current.delete(id);
                        setTabs(tabs.filter((x) => x !== id));
                        if (active === id) select();
                      }}
                    >
                      <X size={13} />
                    </button>
                  </div>
                )
              );
            })}
          </div>
        )}
        {!p ? (
          <div className="home">
            <header>
              <h1>{section}</h1>
              <div className="search">
                <Search />
                <input
                  placeholder={
                    isTemplate ? "Search templates" : "Search projects"
                  }
                  value={q}
                  onChange={(e) => query(e.target.value)}
                />
              </div>
              <Preserve notice={notice} />
              <button className="primary" onClick={() => file.current?.click()}>
                <FolderOpen />
                Open file
              </button>
            </header>
            {failed.length > 0 && (
              <div className="saveFailures" role="alert">
                <strong>Unsaved changes on this device</strong>
                {failed.map((d) => (
                  <div key={d.id}>
                    <button onClick={() => select(d.id)}>
                      {d.name || "Untitled"}
                    </button>
                    <button onClick={() => save(d)}>
                      <RotateCw size={15} /> Retry save
                    </button>
                  </div>
                ))}
              </div>
            )}
            {section === "Home" && !q && (
              <>
                <h2>Create new</h2>
                <div className="launch">
                  {apps.map((n, i) => (
                    <button
                      key={n}
                      style={{ "--accent": colors[i] } as any}
                      onClick={() => open(project(i))}
                    >
                      <Icon i={i} size={62} />
                      <div>
                        <b>{n}</b>
                        <small>{nouns[i]}</small>
                      </div>
                      <Plus size={17} />
                    </button>
                  ))}
                </div>
              </>
            )}
            <div className="row heading">
              <h2>
                {q
                  ? "Search results"
                  : section === "Home"
                    ? "Recent projects"
                    : isTemplate
                      ? "Choose a template"
                      : "Projects"}
              </h2>
              {kind >= 0 && (
                <button className="primary" onClick={() => open(project(kind))}>
                  <Plus />
                  New {nouns[kind]}
                </button>
              )}
              <div className="grow" />
              {!layout && (
                <input
                  type="range"
                  title="Thumbnail size"
                  min="180"
                  max="340"
                  value={size}
                  onChange={(e) => resize(+e.target.value)}
                />
              )}
              <div className="segment">
                <button
                  title="Grid"
                  className={!layout ? "selected" : ""}
                  onClick={() => view(false)}
                >
                  <LayoutGrid />
                </button>
                <button
                  title="List"
                  className={layout ? "selected" : ""}
                  onClick={() => view(true)}
                >
                  <List />
                </button>
              </div>
            </div>
            {isTemplate && (
              <div
                className="templateFilters"
                role="group"
                aria-label="Template filters"
              >
                {["All", ...apps, "Personal"].map((name, i) => (
                  <button
                    key={name}
                    aria-pressed={category === i - 1}
                    onClick={() => chooseCategory(i - 1)}
                  >
                    {i > 0 && i < 5 && <Icon i={i - 1} size={19} />}
                    {name}
                  </button>
                ))}
              </div>
            )}
            {list.length ? (
              cards(
                section === "Home" && !q ? list.slice(0, 8) : list,
                isTemplate,
              )
            ) : (
              <div className="empty">
                {isTemplate
                  ? category === 4 && !personal.length
                    ? "Choose Export → Save as template in any editor to add a personal template."
                    : "No matching templates"
                  : "No matching projects"}
              </div>
            )}
            {section === "Home" && !q && (
              <>
                <div className="row heading">
                  <h2>Templates</h2>
                  <div className="grow" />
                  <button className="link" onClick={() => go("Templates")}>
                    View all <ChevronRight />
                  </button>
                </div>
                {cards(
                  [templates[1], templates[5], templates[12], templates[16]],
                  true,
                )}
              </>
            )}
          </div>
        ) : (
          <>
            {shortcuts&&<ShortcutHelp close={()=>help(false)} type={p.type}/>}
            <header className="dochead">
              <HelpButton open={()=>help(true)}/>
              <Icon i={p.type} size={31} />
              <input
                aria-label="Project name"
                value={p.name}
                onChange={(e) => put({ ...p, name: e.target.value })}
              />
              {pending.get(p.id)?.failed ? (
                <button
                  className="retrySave"
                  onClick={() => save(p)}
                  title="Local save failed. Retry or export an Omega project."
                >
                  <AlertTriangle size={15} /> Retry save
                </button>
              ) : (
                <small role="status">
                  {pending.has(p.id) ? (
                    "Saving…"
                  ) : (
                    <>
                      <Check size={15} />
                      Saved locally
                    </>
                  )}
                </small>
              )}
              <div className="grow" />
              {p.type === 0 && <div className="wrSearch" />}
              <button
                title="Version history"
                onClick={() => {
                  menu(false);
                  historyMode(true);
                }}
              >
                <History />
                Versions
              </button>
              <button
                title="Open previous checkpoint as a copy"
                onClick={restore}
              >
                Recover
              </button>
              <button
                title="Undo"
                onClick={() => step()}
                disabled={!past.current.length}
              >
                <Undo2 />
              </button>
              <button
                title="Redo"
                onClick={() => step(false)}
                disabled={!future.current.length}
              >
                <Redo2 />
              </button>
              {p.type === 2 && (
                <button onClick={() => makeMovie()}>
                  <Play />
                  Create Video
                </button>
              )}
              <button onClick={() => file.current?.click()}>
                <FolderOpen />
                Open
              </button>
              <button className="primary" onClick={() => menu(!exporting)}>
                <Download />
                Export
              </button>
              {exporting && (
                <div className="menu">
                  <button
                    onClick={() => {
                      menu(false);
                      setNaming(true);
                    }}
                  >
                    Save as template
                  </button>
                  {[
                    "omega",
                    ...[
                      ["docx", "odt", "rtf", "epub", "txt", "pdf"],
                      ["xlsx", "ods", "csv", "pdf"],
                      ["pptx", "png", "pdf"],
                      [],
                    ][p.type],
                  ].map((ext) => (
                    <button key={ext} onClick={() => send(ext)}>
                      {ext === "omega" ? "Omega project" : ext.toUpperCase()}
                    </button>
                  ))}
                  {p.type === 1 && modelFiles.current.has(p.id) && (
                    <button
                      onClick={() => {
                        menu(false);
                        setCopyId(p.id);
                      }}
                    >
                      Power Pivot copy
                    </button>
                  )}
                  {p.type === 1 && p.data.some((s) => s.pivot) && (
                    <button
                      title="Add native PivotTable sheets and source caches alongside the Omega summaries"
                      onClick={() => send("xlsx", "pivots")}
                    >
                      XLSX + native PivotTables
                    </button>
                  )}
                  {p.type === 1 && p.data.some((s) => s.modelReport || s.pivot || s.modelCatalog) && (
                    <button
                      title="Include editable Omega reports, imported measures and relationship presets"
                      onClick={() => send("xlsx", true)}
                    >
                      XLSX with Omega reports
                    </button>
                  )}
                  {p.type < 3 && (
                    <button
                      onClick={() => {
                        menu(false);
                        window.print();
                      }}
                    >
                      Print
                    </button>
                  )}
                </div>
              )}
            </header>
            <Guard key={p.id}>
              <Editor
                movie={makeMovie}
                step={step}
                send={send}
                openFile={() => file.current?.click()}
                docs={docs.filter((d) => d.type === 0 && d.id !== active)}
                key={p.id}
                data={p.data}
                update={change}
                idx={idx}
                index={index}
                notice={notice}
                name={p.name}
              />
            </Guard>
          </>
        )}
      </section>
      {copyId && p?.id === copyId && modelFiles.current.has(copyId) && (
        <ModelCopy
          source={modelFiles.current.get(copyId)}
          sheets={p.data}
          close={() => setCopyId("")}
        />
      )}
      {naming && p && (
        <TemplateDialog
          p={p}
          items={personal}
          close={() => setNaming(false)}
          commit={async (item) => {
            const ok = await save(item);
            if (!ok) {
              forget(item.id);
              throw Error("Template save failed");
            }
            setPersonal((old) => [item, ...old]);
            notice("Saved in Templates → Personal");
          }}
        />
      )}
      {historyOpen && p && (
        <Versions
          key={p.id}
          {...{ p, open, notice, Preview }}
          close={() => historyMode(false)}
        />
      )}
      {settings && (
        <div className="shade" onClick={() => show(false)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <h2>Appearance</h2>
            <div className="row">
              {["system", "light", "dark"].map((n, i) => {
                const I = [Monitor, Sun, Moon][i];
                return (
                  <button
                    key={n}
                    className={theme === n ? "primary" : ""}
                    onClick={() => mode(n)}
                  >
                    <I />
                    {n}
                  </button>
                );
              })}
            </div>
            <p>Omega Office 0.134 · GPL v3 or later</p>
            {window.office && (
              <>
                <label>
                  <input
                    type="checkbox"
                    checked={autoCheck}
                    onChange={(e) => {
                      enableChecks(e.target.checked);
                      localStorage.autoCheck = e.target.checked ? "yes" : "no";
                      if (!e.target.checked) {
                        enableFetch(false);
                        localStorage.autoFetch = "no";
                      }
                    }}
                  />{" "}
                  Check GitHub for updates on startup
                </label>
                <label>
                  <input
                    type="checkbox"
                    disabled={!autoCheck}
                    checked={autoFetch && autoCheck}
                    onChange={(e) => {
                      enableFetch(e.target.checked);
                      localStorage.autoFetch = e.target.checked ? "yes" : "no";
                    }}
                  />{" "}
                  Automatically download matching signed updates (up to 500 MiB)
                </label>
                <small>
                  Requires a signed installation. You choose when to install.
                </small>
                {release && (
                  <button
                    onClick={async () => {
                      if (staged !== release) return prepareRelease(release);
                      try {
                        if (!(await window.office.showRelease(release)))
                          notice("Check for updates again");
                      } catch {
                        notice("Update could not be verified");
                        stage("");
                      }
                    }}
                  >
                    {staged === release
                      ? "Show verified installer"
                      : "Download and verify update"}
                  </button>
                )}
                <button onClick={() => checkUpdates(true)}>
                  Check for updates
                </button>
                {release && (
                  <button onClick={() => window.office.visitRelease()}>
                    View release {release}
                  </button>
                )}
              </>
            )}
            <button onClick={() => show(false)}>Done</button>
          </div>
        </div>
      )}
      {msg && (
        <button className="toast" onClick={() => notice("")}>
          {msg}
          <X />
        </button>
      )}
    </main>
  );
}
function Notes() {
  const [state, show] = useState<any>();
  const bridge = (window as any).notes;
  useEffect(() => {
    bridge.listen(show);
    window.onkeydown = (e) => {
      if (["Escape", "ArrowLeft", "ArrowRight"].includes(e.key))
        bridge.send(e.key);
    };
  }, []);
  if (!state) return null;
  const { current, next, idx, total } = state;
  return (
    <main className="speaker">
      <h2>
        Presenter view · {idx + 1} / {total}
      </h2>
      <div style={{ display: "grid", gridTemplateColumns: "3fr 2fr", gap: 24 }}>
        <div>
          Now
          <SlideView s={current} />
        </div>
        <div>Next{next ? <SlideView s={next} /> : " · End"}</div>
      </div>
      <p>{current.notes || "No speaker notes"}</p>
      {["Previous", "Next slide", "End show"].map((label, i) => (
        <button
          key={i}
          onClick={() => bridge.send(["ArrowLeft", "ArrowRight", "Escape"][i])}
        >
          {label}
        </button>
      ))}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(
  location.search === "?reader=1" ? (
    <Reader />
  ) : location.search === "?presenter=1" ? (
    <Notes />
  ) : (
    <App />
  ),
);
