import { BASE_FONTS, querySystemFonts } from "./systemFonts";
import {SpellCheck} from "lucide-react";
import {Proofing} from "./proofing";
import { soundNames, encodeWave, wavPrefix, wavLimit } from "./transitionSound";
import { starts } from "./animationSchedule";
import { entrances } from "./entrances";
import { Recorder } from "./recorder";
import React, { useState } from "react";
import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  Bold,
  Italic,
  Underline,
  CaseSensitive,
  Plus,
  Copy,
  Scissors,
  Clipboard,
  Trash2,
  Type,
  Square,
  FilePlus2,
  FileDown,
  Printer,
  FolderOpen,
  MonitorPlay,
  PanelRight,
  Play,
  Presentation,
  Star,
  GalleryVerticalEnd,
  Grid2X2,
  LayoutTemplate,
  Sun,
  EyeOff,
  Eye,
  ChevronDown,
  ChevronUp,
  Search,
  ImagePlus,
  Camera,
  Film,
  Calendar,
  MessageSquare,
  CheckCheck,
  Clock,
  MousePointer2,
  ArrowUp,
  ArrowDown,
  Video,
  Pause,
  RotateCcw,
  Layers,
  Paintbrush,
  FileImage,
  Palette,
  Scan,
  Shapes,
  List,
  ALargeSmall,
  PanelLeft,
  NotebookPen,
} from "lucide-react";
import { slide, textBox, bitmap } from "./model";
import "./slideRibbon.css";

const tabs = [
  "File",
  "Home",
  "Insert",
  "Design",
  "Transitions",
  "Animations",
  "Slide Show",
  "Record",
  "Review",
  "View",
  "Help",
];
const themes = [
  ["Paper", "#ffffff", "#1f3045", "#cf4826", "Arial"],
  ["Lagoon", "#073b43", "#ffffff", "#65dbb9", "Georgia"],
  ["Cobalt", "#173793", "#ffffff", "#91d9ff", "Arial"],
  ["Citrus", "#fff4cb", "#322e12", "#b64618", "Georgia"],
  ["Orchid", "#44225e", "#ffffff", "#fea0ce", "Georgia"],
  ["Clay", "#f8e7de", "#532821", "#a63c1a", "Arial"],
  ["Graphite", "#18212b", "#ffffff", "#8dd3ff", "Verdana"],
  ["Garden", "#e5f7ed", "#113a30", "#087155", "Verdana"],
];
import { transitions, optionFor, effectOptions } from "./transitions";
export { transitions };
const layouts = {
  Title: [
    textBox("Presentation title", 72, 184, 60),
    { ...textBox("Add a subtitle", 75, 280, 29), bold: false },
  ],
  "Title and content": [
    textBox("Slide title", 60, 44, 44),
    { ...textBox("Add your content", 60, 150, 28), bold: false, h: 315 },
  ],
  "Two columns": [
    textBox("Slide title", 60, 44, 44),
    ...[60, 504].map((x, i) => ({
      ...textBox("Column " + (i + 1), x, 144, 28),
      bold: false,
      w: 395,
      h: 325,
    })),
  ],
  Section: [textBox("01", 64, 148, 36), textBox("Section title", 64, 210, 66)],
  Blank: [],
};
function Group({ name, children, paged = false }) {
  const grid = React.useRef<HTMLDivElement>(null);
  function page(direction: number) {
    const el = grid.current;
    if (el) el.scrollTop += direction * el.clientHeight;
  }
  return (
    <section aria-label={name}>
      <div ref={grid}>{children}</div>
      {paged && (
        <aside className="prGalleryPages">
          <button title="Previous transitions" onClick={() => page(-1)}><ChevronUp /></button>
          <button title="More transitions" onClick={() => page(1)}><ChevronDown /></button>
        </aside>
      )}
      <small>{name}</small>
    </section>
  );
}
function Tool({
  icon: I,
  label,
  run,
  on = false,
  disabled = false,
  compact = false,
}) {
  return (
    <button
      type="button"
      className={compact ? "prMini" : "prTool"}
      title={label}
      aria-label={label}
      disabled={disabled}
      aria-pressed={on}
      onClick={run}
    >
      <I />
      {!compact && <span>{label}</span>}
    </button>
  );
}
export function SlideRibbon(p) {
  const {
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
    image,
    diagram,
    video,
    presenter,
    present,
    openFile,
    send,
    panel,
    toggle,
    view,
    setView,
    notice,
    movie,
  } = p;
  const [proof,proofMode]=useState(false);
  const [tab, choose] = useState("Home"),
    [fold, collapse] = useState(false),
    [clip, copy] = useState(null),
    [find, query] = useState(""),
    [replace, substitute] = useState(""),
    [scope, setScope] = useState(false),
    [start, setStart] = useState(0),
    [paint, brush] = useState(null);
  const waveInput = React.useRef<HTMLInputElement>(null);
  const customSound =
    typeof s.transitionSound === "string" &&
    s.transitionSound.startsWith(wavPrefix);
  const resolved = p.timing[n];
  const text = item && !item.shape && !item.src;
  const patch = (o) => item && edit(n, o);
  const setting = (o) => setView({ ...view, ...o });
  const title = (label, I, run, on = false, disabled = false) => (
    <Tool key={label} icon={I} {...{ label, run, on, disabled }} />
  );
  const mini = (label, I, run, on = false, disabled = false) => (
    <Tool key={label} icon={I} {...{ label, run, on, disabled }} compact />
  );
  const extra = (key) => {
    toggle(true);
    requestAnimationFrame(() => {
      const el = document.querySelector(
        ".prStudio .panel " + key,
      ) as HTMLElement;
      if (el) {
        el.closest("details")?.setAttribute("open", "");
        el.scrollIntoView({ block: "center" });
        el.focus();
      }
    });
  };
  function foreground(bg: string) {
    if (!/^#[a-f0-9]{6}$/i.test(bg))
      return s.items.find((x) => x.text)?.color || "#ffffff";
    const [r, g, b] = bg
      .slice(1)
      .match(/../g)!
      .map((hex) => {
        const v = parseInt(hex, 16) / 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#101827" : "#ffffff";
  }
  function inheritedArtwork() {
    return s.artwork?.length
      ? { artwork: structuredClone(s.artwork), hideArtwork: s.hideArtwork }
      : {};
  }
  function newSlide(layout) {
    const next = structuredClone(layouts[layout]);
    const bg = s.bg.startsWith("#") ? s.bg : "#ffffff";
    insert({
      ...slide(),
      ...inheritedArtwork(),
      bg,
      items: next.map((a) => ({
        ...a,
        color: foreground(bg),
      })),
    });
  }
  const slides = (
    <Group name="Slides">
      {title("New slide", FilePlus2, () =>
        insert({
          ...slide(),
          ...inheritedArtwork(),
          bg: p.master.background || (s.artwork?.length ? s.bg : "#ffffff"),
        }),
      )}
      <div className="prStack">
        <select
          value=""
          aria-label="New slide layout"
          onChange={(e) => newSlide(e.target.value)}
        >
          <option value="" disabled>
            Layout
          </option>
          {Object.keys(layouts).map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <div>
          {mini("Duplicate slide", Copy, () => insert(structuredClone(s)))}
          {mini(
            "Delete slide",
            Trash2,
            () => {
              update(data.filter((_, i) => i !== idx));
              jump(Math.max(0, idx - 1));
            },
            false,
            data.length === 1,
          )}
        </div>
      </div>
    </Group>
  );
  const show = () => present();
  const findText = () => {
    const hits = data.flatMap((a, i) =>
      a.items.flatMap((x, j) =>
        x.text?.toLowerCase().includes(find.toLowerCase()) ? [{ i, j }] : [],
      ),
    );
    const hit =
      hits.find((h) => h.i > idx || (h.i === idx && h.j > n)) || hits[0];
    if (!hit) return notice("No matching slide text");
    jump(hit.i);
    sel(hit.j);
    setting({ sorter: false });
  };
  const search = (
    <Group name="Editing">
      <div className="prStack">
        <div>
          <input
            placeholder="Find text"
            aria-label="Find slide text"
            value={find}
            onChange={(e) => query(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && find) findText();
            }}
          />
          {mini("Find next", Search, findText, false, !find)}
        </div>
        <div>
          <input
            placeholder="Replace with"
            aria-label="Replace slide text"
            value={replace}
            onChange={(e) => substitute(e.target.value)}
          />
          {mini(
            "Replace all exact matches",
            CheckCheck,
            () => {
              const next = data.map((a) => ({
                ...a,
                items: a.items.map((x) =>
                  x.text ? { ...x, text: x.text.split(find).join(replace) } : x,
                ),
              }));
              if (
                !data.some((a) => a.items.some((x) => x.text?.includes(find)))
              )
                return notice("No exact matches");
              update(next);
            },
            false,
            !find,
          )}
        </div>
      </div>
    </Group>
  );
  const format = (key) =>
    patch({ [key]: !Boolean(item[key] ?? key === "bold") });
  const sample = (a, t) => ({
    ...a,
    bg: t[1],
    items: a.items.map((v, i) =>
      v.src ? v : { ...v, color: v.shape ? t[3] : t[2], font: t[4] },
    ),
  });
  const inspector = () => extra('[aria-label="Speaker notes"]');
  const preview = () => present(true);
  const effects = tab === "Transitions";
  const currentEffect = s.transition ?? "Fade";
  React.useLayoutEffect(()=>{
    if(!effects)return;
    const selected=document.querySelector<HTMLElement>('.prBand .prEffect[aria-pressed="true"]');
    const gallery=selected?.parentElement;
    if(gallery){
      const dy=selected.getBoundingClientRect().top-gallery.getBoundingClientRect().top;
      if(dy<0||dy+selected.offsetHeight>gallery.clientHeight)gallery.scrollTop+=dy;
    }
  },[effects,currentEffect]);
  const options = effectOptions(currentEffect);
  const screenshot =
    window.office?.writerCapture &&
    title("Screenshot", Camera, async () => {
      try {
        const src = await window.office.writerCapture();
        if (!src) return;
        const pic = await bitmap(src),
          k = Math.min(820 / pic.width, 440 / pic.height);
        add({ src, x: 70, y: 50, w: pic.width * k, h: pic.height * k });
      } catch {
        notice("Screen capture unavailable");
      }
    });
  const notes = (
    <Group name="Notes">
      {title("Speaker notes", NotebookPen, inspector)}
      <textarea
        aria-label="Quick notes"
        placeholder="Add speaker notes"
        value={s.notes || ""}
        onChange={(e) => change({ notes: e.target.value })}
      />
    </Group>
  );
  const startShow = (
    <Group name="Start slide show">
      {title("From beginning", Presentation, () => {
        p.begin();
      })}
      {title("From current slide", MonitorPlay, show)}
      {presenter}
    </Group>
  );
  return (
    <div className="prRibbon">
      {proof && <Proofing mode="Slides" data={data} update={update} close={()=>proofMode(false)}/>}
      <div className="prNav">
        <nav aria-label="Slides ribbon">
          {tabs.map((t) => (
            <button
              key={t}
              aria-pressed={tab === t}
              onClick={() => {
                choose(t);
                collapse(false);
              }}
            >
              {t}
            </button>
          ))}
        </nav>
        <div className="grow" />
        <button className="prPresent" onClick={show}>
          <Play />
          Present
        </button>
        {mini("Inspector", PanelRight, () => toggle(!panel), panel)}
        {mini(
          fold ? "Expand ribbon" : "Collapse ribbon",
          fold ? ChevronDown : ChevronUp,
          () => collapse(!fold),
        )}
      </div>
      {!fold && (
        <div className="prBand" key={tab}>
          {tab === "File" && (
            <>
              <Group name="Presentation">
                {title("Open file", FolderOpen, openFile)}
                {title("Save project", FileDown, () => send("omega"))}
              </Group>
              <Group name="Export">
                {["pptx", "pdf", "png"].map((ext) =>
                  title(
                    ext.toUpperCase(),
                    ext === "png" ? FileImage : FileDown,
                    () => send(ext),
                  ),
                )}
                {title("Print", Printer, () => window.print())}
                {title("Make video", Film, movie)}
              </Group>
            </>
          )}
          {tab === "Home" && (
            <>
              <Group name="Clipboard">
                {title(
                  "Paste",
                  Clipboard,
                  () =>
                    add({
                      ...structuredClone(clip),
                      groups: undefined,
                      x: Math.min(clip.x + 16, 900),
                      y: Math.min(clip.y + 16, 490),
                    }),
                  false,
                  !clip,
                )}
                <div className="prStack">
                  {mini(
                    "Cut",
                    Scissors,
                    () => {
                      copy(item);
                      change({ items: s.items.filter((_, j) => j !== n) });
                      sel(-1);
                    },
                    false,
                    !item,
                  )}
                  {mini("Copy", Copy, () => copy(item), false, !item)}
                </div>
              </Group>
              {slides}
              <Group name="Font">
                <div className="prStack">
                  <div>
                    <select
                      aria-label="Slide font"
                      disabled={!text}
                      value={item?.font || "Arial"}
                      onFocus={() => {
                        querySystemFonts().then((list) => {
                          const sel = document.querySelector<HTMLSelectElement>('select[aria-label="Slide font"]');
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
                      onChange={(e) => patch({ font: e.target.value })}
                    >
                      {Array.from(new Set([...BASE_FONTS, item?.font]))
                        .filter(Boolean)
                        .map((f) => (
                          <option key={f}>{f}</option>
                        ))}
                    </select>
                    <input
                      aria-label="Font size"
                      type="number"
                      min="4"
                      max="300"
                      disabled={!text}
                      value={text ? item.size : ""}
                      onChange={(e) =>
                        patch({
                          size: Math.max(4, Math.min(300, +e.target.value)),
                        })
                      }
                    />
                  </div>
                  <div>
                    {mini(
                      "Bold",
                      Bold,
                      () => format("bold"),
                      text && item.bold !== false,
                      !text,
                    )}
                    {mini(
                      "Italic",
                      Italic,
                      () => format("italic"),
                      !!item?.italic,
                      !text,
                    )}
                    {mini(
                      "Underline",
                      Underline,
                      () => format("underline"),
                      !!item?.underline,
                      !text,
                    )}
                    {mini(
                      "Change case",
                      CaseSensitive,
                      () =>
                        patch({
                          text:
                            item.text === item.text.toUpperCase()
                              ? item.text.toLowerCase()
                              : item.text.toUpperCase(),
                        }),
                      false,
                      !text,
                    )}
                    <input
                      type="color"
                      aria-label="Object color"
                      disabled={!item || !!item.src}
                      value={
                        item?.color === "white"
                          ? "#ffffff"
                          : item?.color || "#182236"
                      }
                      onChange={(e) => patch({ color: e.target.value })}
                    />
                  </div>
                </div>
              </Group>
              <Group name="Paragraph">
                <div className="prStack">
                  <div>
                    {["left", "center", "right"].map((a, i) =>
                      mini(
                        "Text " + a,
                        [AlignLeft, AlignCenter, AlignRight][i],
                        () => patch({ align: a }),
                        text && (item.align || "left") === a,
                        !text,
                      ),
                    )}
                  </div>
                  <div>
                    {mini(
                      "Increase font size",
                      ALargeSmall,
                      () => patch({ size: Math.min(300, item.size + 2) }),
                      false,
                      !text,
                    )}
                    {mini(
                      "Reset font",
                      RotateCcw,
                      () =>
                        patch({
                          font: "Arial",
                          bold: false,
                          italic: false,
                          underline: false,
                          align: "left",
                        }),
                      false,
                      !text,
                    )}
                  </div>
                </div>
              </Group>
              <Group name="Drawing">
                {title("Text box", Type, () =>
                  add({ ...textBox(), color: foreground(s.bg) }),
                )}
                {title("Shape", Square, () =>
                  add({
                    ...textBox("", 120, 90, 0, "#5388f5"),
                    shape: true,
                    w: 200,
                    h: 150,
                  }),
                )}
                {diagram}
              </Group>
              {search}
              <Group name="Media">
                {video}
                {presenter}
              </Group>
            </>
          )}
          {tab === "Insert" && (
            <>
              {slides}
              <Group name="Images">
                {image}
                {screenshot}
              </Group>
              <Group name="Illustrations">
                {title("Rectangle", Square, () =>
                  add({
                    ...textBox("", 120, 90, 0, "#0d9488"),
                    shape: true,
                    w: 200,
                    h: 150,
                  }),
                )}
                {diagram}
              </Group>
              <Group name="Text">
                {title("Text box", Type, () =>
                  add({ ...textBox(), color: foreground(s.bg) }),
                )}
                {title("Date and time", Calendar, () =>
                  add(
                    textBox(
                      new Date().toLocaleString(),
                      70,
                      400,
                      22,
                      foreground(s.bg),
                    ),
                  ),
                )}
                {title("Header & footer", NotebookPen, () =>
                  extra("details summary"),
                )}
                {title(
                  "Slide number",
                  List,
                  () => p.apply({ number: p.master.number ? 0 : 1 }),
                  !!p.master.number,
                )}
              </Group>
              <Group name="Media">{video}</Group>
            </>
          )}
          {tab === "Design" && (
            <>
              <Group name="Themes">
                {themes.map((t) => (
                  <button
                    key={t[0]}
                    className="prTheme"
                    title={t[0]}
                    onClick={() =>
                      update(
                        data.map((a, i) =>
                          scope || i === idx ? sample(a, t) : a,
                        ),
                      )
                    }
                  >
                    <b
                      style={{
                        background: t[1],
                        color: t[2],
                        fontFamily: t[4],
                      }}
                    >
                      Aa
                      <i style={{ background: t[3] }} />
                    </b>
                    {t[0]}
                  </button>
                ))}
              </Group>
              <Group name="Customize">
                <label>
                  <input
                    type="checkbox"
                    checked={scope}
                    onChange={(e) => setScope(e.target.checked)}
                  />
                  All slides
                </label>
                {title("Slide size", Scan, () =>
                  extra('[aria-label="Slide size preset"]'),
                )}
                {title("Background", Palette, () =>
                  extra('[aria-label="Slide background"]'),
                )}
                {title("Edit master", Layers, () => extra("details summary"))}
              </Group>
            </>
          )}
          {(effects || tab === "Animations") && (
            <>
              <Group name="Preview">{title("Preview", Play, preview)}</Group>
              <Group
                paged={effects}
                name={
                  effects ? "Transition to this slide" : "Entrance animation"
                }
              >
                {(effects ? transitions : entrances).map((v, i) => (
                  <button
                    key={v}
                    title={v}
                    className="prEffect"
                    disabled={!effects && !item}
                    aria-pressed={
                      (effects
                        ? s.transition || "Fade"
                        : item?.enter || "None") === v
                    }
                    onClick={() =>
                      effects
                        ? change({
                            transition: v,
                            transitionOption:
                              s.transition === v
                                ? s.transitionOption
                                : undefined,
                          })
                        : patch({ enter: v })
                    }
                  >
                    {effects ? (
                      <i data-fx={v} />
                    ) : (
                      <Star
                        style={{
                          fill: i ? "#73c379" : "none",
                          color: i ? "#247e45" : "#888",
                          transform: "rotate(" + i * 14 + "deg)",
                        }}
                      />
                    )}
                    {v}
                  </button>
                ))}
              </Group>
              {effects ? (
                <Group name="Timing">
                  <div className="prStack">
                    <select
                      aria-label="Transition sound"
                      title="Transition sound"
                      value={customSound ? "Custom" : s.transitionSound || ""}
                      onChange={(e) => {
                        const sound = e.target.value;
                        if (sound === "Choose") waveInput.current?.click();
                        else
                          change({
                            transitionSound: sound,
                            soundLoop:
                              !!sound && sound !== "Stop" && !!s.soundLoop,
                          });
                      }}
                    >
                      <option value="">No sound</option>
                      {soundNames.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                      {customSound && (
                        <option value="Custom">Custom WAV</option>
                      )}
                      <option value="Stop">Stop previous</option>
                      <option value="Choose">Choose WAV…</option>
                    </select>
                    <input
                      hidden
                      type="file"
                      accept=".wav,audio/wav"
                      aria-label="Import transition WAV"
                      ref={waveInput}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (!file) return;
                        try {
                          const sound =
                            file.size <= wavLimit &&
                            encodeWave(
                              new Uint8Array(await file.arrayBuffer()),
                            );
                          if (!sound) throw Error();
                          change({ transitionSound: sound });
                        } catch {
                          notice(
                            "Choose a mono or stereo PCM WAV up to 1 MiB.",
                          );
                        }
                      }}
                    />
                    <label title="Loop until another sound or a stop action">
                      <input
                        type="checkbox"
                        checked={!!s.soundLoop}
                        disabled={
                          !s.transitionSound || s.transitionSound === "Stop"
                        }
                        onChange={(e) =>
                          change({ soundLoop: e.target.checked })
                        }
                      />
                      Loop sound
                    </label>
                  </div>
                  <div className="prStack">
                    <select
                      aria-label="Effect options"
                      title="Effect options"
                      disabled={!options.length}
                      value={optionFor(currentEffect, s.transitionOption) ?? ""}
                      onChange={(e) =>
                        change({ transitionOption: e.target.value })
                      }
                    >
                      {options.length ? (
                        options.map(([v, l]) => (
                          <option key={v} value={v}>
                            {l}
                          </option>
                        ))
                      ) : (
                        <option value="">No options</option>
                      )}
                    </select>
                    <label>
                      <input
                        type="checkbox"
                        checked={s.advanceClick !== false}
                        onChange={(e) =>
                          change({ advanceClick: e.target.checked })
                        }
                      />
                      On mouse click
                    </label>
                  </div>
                  <div className="prStack">
                    {[
                      ["Duration", "speed", 0.8, 10],
                      ["After", "advanceSeconds", 0, 3600],
                    ].map(([l, k, d, max]: any) => (
                      <label key={k}>
                        {l}
                        <input
                          aria-label={l + " seconds"}
                          type="number"
                          min={d ? 0.1 : 0}
                          max={max}
                          step=".1"
                          value={s[k] ?? d}
                          onChange={(e) =>
                            change({
                              [k]: Math.max(
                                d ? 0.1 : 0,
                                Math.min(max, +e.target.value),
                              ),
                            })
                          }
                        />
                      </label>
                    ))}
                  </div>

                  {title("Apply to all", CheckCheck, () =>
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
                    ),
                  )}
                </Group>
              ) : (
                <>
                  <Group name="Advanced animation">
                    {title(
                      "Animation pane",
                      List,
                      () => {
                        const show = !view.timeline || !panel;
                        setting({ timeline: show, sorter: false });
                        if (show) extra(".prTimeline");
                      },
                      view.timeline && panel,
                    )}
                    {title(
                      paint ? "Apply animation" : "Animation painter",
                      Paintbrush,
                      () => {
                        if (paint) {
                          patch(paint);
                          brush(null);
                        } else
                          brush(
                            Object.fromEntries(
                              [
                                "enter",
                                "duration",
                                "delay",
                                "cue",
                                "startMode",
                                "after",
                                "hold",
                                "afterDuration",
                                "afterCue",
                                "pathX",
                                "pathY",
                              ].map((k) => [k, item[k]]),
                            ),
                          );
                      },
                      !!paint,
                      !item,
                    )}
                  </Group>
                  <Group name="Timing">
                    <div className="prStack">
                      <label>
                        Start
                        <select
                          aria-label="Animation start"
                          disabled={!item}
                          value={item?.startMode || "Manual"}
                          onChange={(e) => {
                            const startMode = e.target.value;
                            patch({
                              startMode,
                              cue: resolved.cue ?? 0,
                              delay:
                                startMode === "Manual"
                                  ? (resolved.delay ?? 0)
                                  : 0,
                            });
                          }}
                        >
                          {starts.map((mode) => (
                            <option
                              key={mode}
                              disabled={
                                (mode === "On Click" &&
                                  p.timing[n - 1]?.cue >= 20) ||
                                (n === 0 && mode.endsWith("Previous"))
                              }
                            >
                              {mode}
                            </option>
                          ))}
                        </select>
                      </label>
                      {["duration", "delay"].map((k) => (
                        <label key={k}>
                          {k === "duration" ? "Duration" : "Delay"}
                          <input
                            type="number"
                            min={0}
                            max={3600}
                            step=".1"
                            aria-label={"Animation " + k + " seconds"}
                            disabled={!item}
                            value={item?.[k] ?? (k === "duration" ? 0.65 : 0)}
                            onChange={(e) =>
                              patch({
                                [k]: Math.min(
                                  3600,
                                  Math.max(0, +e.target.value),
                                ),
                              })
                            }
                          />
                        </label>
                      ))}
                    </div>
                    {title(
                      "Timing",
                      Clock,
                      () => extra('[aria-label="Click group"]'),
                      false,
                      !item,
                    )}
                    {title(
                      "Earlier",
                      ArrowUp,
                      () =>
                        patch({
                          startMode: "Manual",
                          delay: resolved.delay ?? 0,
                          cue: resolved.cue - 1,
                        }),
                      false,
                      !resolved?.cue,
                    )}
                    {title(
                      "Later",
                      ArrowDown,
                      () =>
                        patch({
                          startMode: "Manual",
                          delay: resolved.delay ?? 0,
                          cue: (resolved.cue || 0) + 1,
                        }),
                      false,
                      !item || resolved?.cue === 20,
                    )}
                  </Group>
                </>
              )}
            </>
          )}
          {tab === "Slide Show" && (
            <>
              {startShow}
              <Group name="Set up">
                {title(
                  "Use timings",
                  Clock,
                  () => setting({ manual: !view.manual }),
                  !view.manual,
                )}
                {title(
                  s.hidden ? "Unhide slide" : "Hide slide",
                  EyeOff,
                  () => change({ hidden: !s.hidden }),
                  !!s.hidden,
                )}
                {title("Rehearse", Play, p.rehearse)}
              </Group>
              {notes}
            </>
          )}
          {tab === "Record" && (
            <>
              <Group name="Capture">
                <Recorder
                  slides
                  notice={notice}
                  save={(take, length) => movie(take, length)}
                />
              </Group>
              <Group name="Rehearse timings">
                {title(
                  start ? "Save timing" : "Start timer",
                  start ? Pause : Clock,
                  () => {
                    if (start) {
                      change({
                        advanceSeconds: Math.max(
                          0.1,
                          Math.min(
                            3600,
                            Math.round((Date.now() - start) / 100) / 10,
                          ),
                        ),
                      });
                      setStart(0);
                    } else setStart(Date.now());
                  },
                  !!start,
                )}
                {title("Reset", RotateCcw, () => setStart(0))}
              </Group>
              <Group name="Content">
                {screenshot}
                {video}
              </Group>
              <Group name="Export">
                {title("Export to video", Film, movie)}
              </Group>
              {notes}
            </>
          )}
          {tab === "Review" && (
            <>
              <Group name="Proofing">{title("Spelling", SpellCheck, () => proofMode(true))}</Group>
              {search}
              {notes}
              <Group name="Accessibility">
                {title("Check slides", Scan, () => {
                  const i = data.findIndex(
                    (a) =>
                      !a.items.length ||
                      a.items.some(
                        (v) => (v.src && !v.alt) || (v.text && v.size < 18),
                      ),
                  );
                  if (i < 0)
                    return notice(
                      "No empty slides, missing descriptions or small text found",
                    );
                  jump(i);
                  notice(
                    "Slide " +
                      (i + 1) +
                      " · Check empty content, image descriptions or text under 18 pt",
                  );
                })}
                <input
                  aria-label="Object name"
                  title="For Morph, use the same unique name starting with !! on both slides"
                  placeholder="Object name"
                  maxLength={200}
                  disabled={!item}
                  value={item?.objectName || ""}
                  onChange={(e) => patch({ objectName: e.target.value })}
                />
                <input
                  disabled={!item?.src}
                  aria-label="Image description"
                  value={item?.alt || ""}
                  placeholder="Image description"
                  onChange={(e) => patch({ alt: e.target.value })}
                />
              </Group>
            </>
          )}
          {tab === "View" && (
            <>
              <Group name="Presentation views">
                {title(
                  "Normal",
                  PanelLeft,
                  () => setting({ sorter: false, outline: false }),
                  !view.sorter && !view.outline,
                )}
                {title(
                  "Outline",
                  List,
                  () => setting({ sorter: false, outline: true }),
                  view.outline,
                )}
                {title(
                  "Slide sorter",
                  Grid2X2,
                  () => setting({ sorter: true, outline: false }),
                  view.sorter,
                )}
                {title("Reading view", Eye, preview)}
              </Group>
              <Group name="Show">
                {title(
                  "Gridlines",
                  Grid2X2,
                  () => setting({ grid: !view.grid }),
                  view.grid,
                )}
                {title(
                  "Guides",
                  Scan,
                  () => setting({ guides: !view.guides }),
                  view.guides,
                )}
                {title("Notes", NotebookPen, inspector)}
                {title(
                  "Grayscale",
                  Sun,
                  () => setting({ gray: !view.gray }),
                  view.gray,
                )}
              </Group>
            </>
          )}
          {tab === "Help" && (
            <>
              <Group name="Editing">
                <p>
                  Drag a thumbnail to reorder slides. Select an object to format
                  it.
                  <br />
                  Use the inspector to edit text, position, timing and notes.
                </p>
              </Group>
              <Group name="Playback">
                <p>
                  Space advances the show. Escape exits.
                  <br />
                  Set After to zero for manual navigation.
                </p>
              </Group>
            </>
          )}
        </div>
      )}
    </div>
  );
}
