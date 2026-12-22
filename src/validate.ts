import { spillAnchor } from "./spillNames";
import { pivotValues } from "./pivotConfig";
import { validFunctions } from "./workbookFunctions";
import { slideSize, validSlideSize } from "./slideSize";
import { modelCells } from "./modelCatalog";
import { tracks } from "./writerColumns";
import { soundData } from "./transitionSound";
import { starts } from "./animationSchedule";
import { validSpark } from "./sparklines";
import { props } from "./styleLinks";
import { rectangle } from "./ranges";
import {
  letter,
  prefix,
  column as colNum,
  rowNum,
  sheetColumns,
  COLUMNS,
} from "./coordinates";
import { clean } from "./model";
function valid(ok: any) {
  if (!ok) throw Error("Invalid or unsupported Omega project");
}
function picture(a) {
  return (
    typeof a === "string" && /^data:image\/(png|jpeg|webp);base64,/i.test(a)
  );
}
function color(a) {
  return typeof a === "string" && /^(white|#[a-f0-9]{6})$/i.test(a);
}
export function validate(p) {
  let d = p?.data;
  valid([0, 1, 2, 3].includes(p?.type) && d);
  if (!p.type) {
    valid(typeof d.html === "string");
    d.html = clean(d.html);
    for (const k of ["pageBorder", "pageColor"])
      if (d[k] != null)
        valid(/^#[a-f0-9]{6}$/i.test(d[k]) && typeof d[k] === "string");
    if (d.watermark != null)
      valid(typeof d.watermark === "string" && d.watermark.length <= 80);
    if (d.parts != null)
      valid(
        Array.isArray(d.parts) &&
          d.parts.length <= 100 &&
          d.parts.every(
            (p) => typeof p?.name === "string" && typeof p.text === "string",
          ),
      );
    if (d.sources != null) {
      valid(Array.isArray(d.sources));
      const tags = new Set();
      for (const s of d.sources) {
        if (s?.tag != null) {
          valid(
            typeof s.tag === "string" &&
              /^[A-Za-z0-9_-]{1,80}$/.test(s.tag) &&
              !tags.has(s.tag),
          );
          tags.add(s.tag);
        }
      }
    }
    if (d.sources != null)
      valid(
        Array.isArray(d.sources) &&
          d.sources.length <= 500 &&
          d.sources.every((s) =>
            ["author", "year", "title", "publisher"].every(
              (k) => typeof s?.[k] === "string",
            ),
          ),
      );
    if (d.lang)
      valid(
        typeof d.lang === "string" &&
          Intl.getCanonicalLocales(d.lang).length === 1,
      );
    if (d.warnings)
      valid(
        Array.isArray(d.warnings) &&
          d.warnings.every((k) => typeof k === "string"),
      );
    if (d.book?.trim === "Custom")
      valid(
        [d.book.customWidth, d.book.customHeight].every(
          (n) => Number.isFinite(n) && n >= 100 && n <= 450,
        ),
      );
    if (d.book) {
      const { boxes = [], story = "", storySize = 11 } = d.book;
      valid(
        Array.isArray(boxes) &&
          boxes.length <= 64 &&
          boxes.every(
            (b) =>
              Number.isInteger(b?.page) &&
              b.page > 0 &&
              b.page <= 200 &&
              [b.x, b.y, b.w, b.h].every(
                (n) => Number.isFinite(n) && n >= 0 && n <= 450,
              ),
          ),
      );
      valid(
        typeof story === "string" &&
          story.length <= 50000 &&
          Number.isFinite(storySize) &&
          storySize >= 6 &&
          storySize <= 72,
      );
    }
    if (d.book?.templates)
      valid(
        Array.isArray(d.book.templates) &&
          d.book.templates.every(
            (t) =>
              typeof t?.name === "string" &&
              t.settings &&
              typeof t.settings === "object" &&
              !t.settings.templates &&
              !["boxes", "story", "storySize"].some((k) => k in t.settings),
          ),
      );
    if (d.namedStyles)
      valid(
        Array.isArray(d.namedStyles) &&
          d.namedStyles.every(
            (st) =>
              st &&
              typeof st.name === "string" &&
              /^Omega[a-f0-9]{32}$/.test(st.id) &&
              ["character", "paragraph"].includes(st.kind) &&
              typeof st.parent === "string" &&
              st.values &&
              Object.entries(st.values).every(
                ([k, v]) => props.includes(k) && typeof v === "string",
              ),
          ),
      );
    if (d.customStyles)
      for (const o of Object.values<any>(d.customStyles))
        valid(
          Object.keys(o).every(
            (k) =>
              [
                "fontWeight",
                "fontSize",
                "fontFamily",
                "fontStyle",
                "fontVariant",
                "marginLeft",
                "marginBottom",
                "textIndent",
                "textAlign",
                "color",
                "lineHeight",
              ].includes(k) && typeof o[k] === "string",
          ),
        );
    if (d.baseline != null) d.baseline = clean(String(d.baseline));
    if (d.book)
      valid(
        ["bleed", "inside", "outside", "top"].every(
          (k) =>
            Number.isFinite(d.book[k]) && d.book[k] >= 0 && d.book[k] <= 40,
        ) && color(d.book.paper),
      );
    for (const name of ["headerTwips", "footerTwips", "gutterTwips"])
      valid(
        d[name] == null ||
          (Number.isInteger(d[name]) && d[name] >= 0 && d[name] <= 14400),
      );
    for (const name of ["mirrorMargins", "gutterAtTop"])
      valid(d[name] == null || typeof d[name] === "boolean");
    valid(
      d.columnGapTwips == null ||
        (Number.isInteger(d.columnGapTwips) &&
          d.columnGapTwips >= 0 &&
          d.columnGapTwips <= 14400),
    );
    valid(
      d.columnTracks == null ||
        (Array.isArray(d.columnTracks) && !!tracks(d.columnTracks, d.columns)),
    );
    valid(d.columnSeparator == null || typeof d.columnSeparator === "boolean");
    d.margin = Number(d.margin) || 70;
  }
  if (p.type === 1) {
    valid(
      Array.isArray(d) &&
        d.length &&
        new Set(d.map((s) => s.name.toLowerCase())).size === d.length,
    );
    valid(d.filter((s) => s.functions?.length).length <= 1);
    for (const s of d) {
      if (s.localFunctions != null) valid(validFunctions(s.localFunctions));
      if (s.functions != null) valid(validFunctions(s.functions));
      valid(
        s.name &&
          typeof s.name === "string" &&
          s.cells &&
          s.styles &&
          ["", "Line", "Bar", "Pie"].includes(s.chart),
      );
      if (s.pictures)
        valid(
          Array.isArray(s.pictures) &&
            s.pictures.length <= 200 &&
            s.pictures.every(
              (p) =>
                typeof p?.key === "string" &&
                rectangle(p.key)?.a === p.key &&
                (p.alt == null || typeof p.alt === "string") &&
                picture(p.src) &&
                p.src.length <= 16000000 &&
                [p.width, p.height].every(
                  (n) => Number.isFinite(n) && n > 0 && n <= 1600,
                ),
            ),
        );
      if (s.sparklines)
        valid(
          Object.keys(s.sparklines).length <= 5000 &&
            Object.entries<any>(s.sparklines).every(([k, v]) =>
              validSpark(k, v),
            ),
        );
      if (s.editable)
        valid(
          Object.keys(s.editable).every(
            (k) => rectangle(k)?.a === k && s.editable[k] === true,
          ),
        );
      for (const attrs of [s.structure, s.protect])
        if (attrs)
          valid(
            typeof attrs === "object" &&
              Object.entries(attrs).every(
                ([k, v]) =>
                  /^[a-zA-Z][a-zA-Z0-9]*$/.test(k) && typeof v === "string",
              ),
          );
      for (const list of [s.locked, s.visuals, s.tables])
        if (list)
          valid(
            Array.isArray(list) &&
              list.every(
                (v) =>
                  rectangle(typeof v === "string" ? v : v.ref)?.size <= 20000,
              ),
          );
      if (s.names)
        valid(
          Object.values(s.names).every(
            (ref: any) => spillAnchor(ref) || rectangle(ref)?.size <= 20000,
          ),
        );
      if (s.printSettings?.printArea)
        valid(typeof s.printSettings.printArea === "string");
      if (s.macroSource != null)
        valid(
          typeof s.macroSource === "string" && s.macroSource.length <= 16000,
        );
      if (s.modelCatalog != null) {
        const { links, measures } = s.modelCatalog;
        valid(
          Array.isArray(links) &&
            links.length <= 256 &&
            links.every(
              (link) =>
                typeof link?.related === "string" &&
                (link.inactive == null || typeof link.inactive === "boolean") &&
                typeof link.relatedRef === "string" &&
                rectangle(link.relatedRef)?.size <= modelCells &&
                [link.many, link.one, link.group].every(
                  (k) => Number.isInteger(k) && k >= 0 && k < 100,
                ),
            ),
        );
        valid(
          Array.isArray(measures) &&
            measures.length <= 512 &&
            measures.every(
              (m) =>
                typeof m?.name === "string" &&
                m.name.length <= 256 &&
                !/[=\r\n\[\]]/.test(m.name) &&
                typeof m.formula === "string" &&
                m.formula.length <= 6000 &&
                typeof m.inferred === "boolean",
            ),
        );
      }
      if (s.modelReport) {
        const m = s.modelReport;
        valid(
          ["source", "related", "ref", "relatedRef", "measures"].every(
            (k) => typeof m[k] === "string",
          ) &&
            m.measures.length <= 6000 &&
            (m.filter == null ||
              (Number.isInteger(m.filter) &&
                m.filter >= -1 &&
                m.filter < 100)) &&
            (m.match == null || typeof m.match === "string") &&
            (!m.secondary ||
              (typeof m.secondary === "string" &&
                typeof m.secondaryRef === "string" &&
                rectangle(m.secondaryRef)?.size <= modelCells &&
                [m.one2, m.many2].every(
                  (k) => Number.isInteger(k) && k >= 0 && k < 100,
                ))) &&
            (m.split == null ||
              (Number.isInteger(m.split) &&
                m.split >= -1 &&
                m.split < (m.secondary ? 200 : 100))) &&
            ["many", "one", "group"].every(
              (k) => Number.isInteger(m[k]) && m[k] >= 0 && m[k] < 100,
            ) &&
            rectangle(m.ref)?.size <= modelCells &&
            (!m.related || rectangle(m.relatedRef)?.size <= modelCells),
        );
      }
      if (s.query)
        valid(
          typeof s.query.source === "string" &&
            typeof s.query.ref === "string" &&
            rectangle(s.query.ref)?.size <= 30000 &&
            Array.isArray(s.query.steps) &&
            s.query.steps.length <= 30 &&
            s.query.steps.every(
              (k) =>
                typeof k.op === "string" &&
                (!k.link ||
                  (typeof k.link.sheet === "string" &&
                    typeof k.link.ref === "string" &&
                    rectangle(k.link.ref)?.size <= 30000 &&
                    Number.isInteger(k.link.key))) &&
                typeof k.arg === "string" &&
                Number.isInteger(k.col),
            ),
        );
      if (s.nativeViews != null)
        valid(
          Array.isArray(s.nativeViews) &&
            s.nativeViews.length <= 64 &&
            s.nativeViews.every(
              (v) =>
                typeof v?.name === "string" &&
                typeof v.config?.source === "string" &&
                typeof v.config.op === "string" &&
                Array.isArray(v.headers) &&
                v.headers.length <= 100 &&
                v.headers.every(
                  (pair) =>
                    Array.isArray(pair) &&
                    pair.length === 2 &&
                    pair.every((x) => typeof x === "string"),
                ),
            ),
        );
      if (s.pivot?.additional !== undefined) pivotValues(s.pivot);
      if (s.pivot?.filters)
        valid(
          Object.values(s.pivot.filters).every(
            (v) => Array.isArray(v) && v.every((t) => typeof t === "string"),
          ),
        );
      if (s.merges)
        valid(
          Array.isArray(s.merges) &&
            s.merges.every((m) => rectangle(m)?.size <= 1000000),
        );
      for (const field of [s.styles, s.formats, s.extras])
        for (const key in field || {})
          valid(
            !!rectangle(key) && !key.includes(":") && key === key.toUpperCase(),
          );
      for (const [key, v] of Object.entries(s.cells))
        valid(
          /^[A-Z]{1,3}[1-9]\d{0,6}$/.test(key) &&
            colNum(key) < COLUMNS &&
            rowNum(key) <= 1048576 &&
            (v == null || ["string", "number", "boolean"].includes(typeof v)),
        );
      for (const st of Object.values<any>(s.styles))
        valid(
          st &&
            Object.keys(st).every(
              (k) =>
                (k === "border" &&
                  /^(none|1px solid #[a-f0-9]{6})$/i.test(st[k])) ||
                (k === "fontFamily" &&
                  typeof st[k] === "string" &&
                  st[k].length <= 255) ||
                (k === "fontSize" && /^\d+(\.\d+)?pt$/.test(st[k])) ||
                (k === "whiteSpace" &&
                  ["pre-wrap", "normal"].includes(st[k])) ||
                k === "fontStyle" ||
                k === "textAlign" ||
                k === "textDecoration" ||
                (k === "color" && (st[k] == null || color(st[k]))) ||
                k === "fontWeight" ||
                (k === "background" && (st[k] == null || color(st[k]))),
            ),
        );
    }
  }
  if (p.type === 2) {
    valid(Array.isArray(d) && d.length);
    for (let slide of d) {
      valid(slide.hidden == null || typeof slide.hidden === "boolean");
      valid(slide.pageSize == null || validSlideSize(slide.pageSize));
      valid(
        slideSize(slide).width === slideSize(d[0]).width &&
          slideSize(slide).height === slideSize(d[0]).height,
      );
      valid(
        (color(slide.bg) || picture(slide.bg)) && Array.isArray(slide.items),
      );
      valid(
        slide.advanceSeconds == null ||
          (Number.isFinite(slide.advanceSeconds) &&
            slide.advanceSeconds >= 0 &&
            slide.advanceSeconds <= 3600),
      );
      valid(
        slide.transitionSound == null ||
          slide.transitionSound === "" ||
          slide.transitionSound === "Stop" ||
          !!soundData(slide.transitionSound),
      );
      valid(slide.soundLoop == null || typeof slide.soundLoop === "boolean");
      if (slide.master)
        valid(
          (!slide.master.background ||
            picture(slide.master.background) ||
            color(slide.master.background)) &&
            color(slide.master.color) &&
            typeof slide.master.footer === "string" &&
            Number.isFinite(slide.master.number),
        );
      valid(
        slide.hideArtwork == null || typeof slide.hideArtwork === "boolean",
      );
      valid(slide.artwork == null || Array.isArray(slide.artwork));
      for (let it of [...(slide.artwork ?? []), ...slide.items])
        valid(
          (it.objectName == null || typeof it.objectName === "string") &&
          [it.duration, it.delay, it.hold, it.afterDuration].every(
            (v) => v == null || (Number.isFinite(v) && v >= 0),
          ) &&
            (it.startMode == null || starts.includes(it.startMode)) &&
            (it.afterCue == null ||
              (Number.isInteger(it.afterCue) &&
                it.afterCue >= 0 &&
                it.afterCue <= 20)) &&
            (it.cue == null ||
              (Number.isInteger(it.cue) && it.cue >= 0 && it.cue <= 20)) &&
            (!it.video || /^data:video\/mp4;base64,/i.test(it.video)) &&
            (it.groups == null ||
              (Array.isArray(it.groups) &&
                it.groups.every(
                  (g) => typeof g === "string" && g.length > 0,
                ))) &&
            (it.rotate == null || Number.isFinite(it.rotate)) &&
            [it.flipH, it.flipV].every(
              (v) => v == null || typeof v === "boolean",
            ) &&
            [it.x, it.y, it.w, it.h].every(Number.isFinite) &&
            (it.src
              ? picture(it.src)
              : color(it.color) &&
                typeof it.text === "string" &&
                Number.isFinite(it.size)),
        );
    }
  }
  if (p.type === 3) {
    d.volume = Number.isFinite(d.volume)
      ? Math.max(0, Math.min(1, d.volume))
      : 1;
    valid(
      Array.isArray(d.scenes) &&
        ["16:9", "9:16", "1:1"].includes(d.ratio) &&
        (!d.music ||
          (typeof d.track === "string" && /^data:audio\//.test(d.music))),
    );
    if (d.narration)
      valid(
        typeof d.voiceName === "string" &&
          /^data:audio\//.test(d.narration) &&
          Number.isFinite(d.offset),
      );
    d.gain = Number.isFinite(d.gain) ? Math.min(1, Math.max(0, d.gain)) : 1;
    if (d.titles)
      valid(
        Array.isArray(d.titles) &&
          d.titles.every(
            (t) =>
              typeof t.text === "string" &&
              color(t.color) &&
              [t.start, t.duration, t.y, t.size].every(Number.isFinite),
          ),
      );
    if (d.overlays)
      valid(
        Array.isArray(d.overlays) &&
          d.overlays.every(
            (a) =>
              a.video &&
              [a.start, a.x, a.y, a.scale, a.opacity].every(Number.isFinite) &&
              a.opacity >= 0 &&
              a.opacity <= 1,
          ),
      );
    for (let s of [...d.scenes, ...(d.overlays ?? [])])
      valid(
        (!s.keys ||
          (Array.isArray(s.keys) &&
            s.keys.every(
              (k, i) =>
                Number.isFinite(k.time) &&
                k.time > (i ? s.keys[i - 1].time : 0) &&
                k.time < 1 &&
                Array.isArray(k.frame) &&
                k.frame.length === 3 &&
                k.frame.every(Number.isFinite) &&
                k.frame[2] >= 1,
            ))) &&
          ["brightness", "contrast", "saturation", "threshold"].every(
            (k) =>
              s[k] == null ||
              (Number.isFinite(s[k]) && s[k] >= 0 && s[k] <= 200),
          ) &&
          picture(s.src) &&
          typeof s.caption === "string" &&
          Number.isFinite(s.duration) &&
          (s.video
            ? /^data:video\/(mp4|webm);base64,/.test(s.video) &&
              typeof s.id === "string" &&
              typeof s.name === "string" &&
              s.duration >= 0.099 &&
              [s.sourceDuration, s.trim, s.rate, s.level].every(
                Number.isFinite,
              ) &&
              s.rate > 0 &&
              s.level >= 0 &&
              s.level <= 1
            : s.duration >= 1 && s.duration <= 120) &&
          Array.isArray(s.frames) &&
          s.frames.length === 2 &&
          s.frames.every(
            (f) =>
              Array.isArray(f) &&
              f.length === 3 &&
              f.every(Number.isFinite) &&
              f[2] >= 1,
          ),
      );
  }
}
