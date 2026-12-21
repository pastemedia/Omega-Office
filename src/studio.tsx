import { place, rotatePicture } from "./pictureLayout";
import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Focus,
  Ruler,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  Settings2,
} from "lucide-react";
import { canvas } from "./model";
import { scripts } from "./review";
const languages = [
  ["en", "English", ""],
  [
    "mni-Mtei",
    "Meitei Mayek",
    "ꯀꯁꯂꯃꯄꯅꯆꯇꯈꯉꯊꯋꯌꯍꯎꯏꯐꯑꯒꯓꯔꯕꯖꯗꯘꯙꯚꯛꯜꯝꯞꯟꯠꯡꯢꯣꯤꯥꯦꯧꯨꯩꯪ꯫꯬꯭꯰꯱꯲꯳꯴꯵꯶꯷꯸꯹",
  ],
  [
    "bn",
    "Bengali",
    "অআইঈউঊঋএঐওঔকখগঘঙচছজঝঞটঠডঢণতথদধনপফবভমযরলশষসহড়ঢ়য়ৎংঃঁািীুূৃেৈোৌ্০১২৩৪৫৬৭৮৯",
  ],
  [
    "hi",
    "Hindi",
    "अआइईउऊऋएऐओऔकखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसहंःँािीुूृेैोौ्०१२३४५६७८९",
  ],
  ...[
    "Gujarati",
    "Gurmukhi",
    "Tamil",
    "Telugu",
    "Kannada",
    "Malayalam",
    "Odia",
  ].map((n, i) => [["gu", "pa", "ta", "te", "kn", "ml", "or"][i], n, ""]),
  ["as", "Assamese", "ৰৱ"],
  ["mni-Beng", "Manipuri · Bengali", ""],
];
export function Stats({
  data,
  root,
  zoom,
  setZoom,
  focus,
  setFocus,
  ruler,
  setRuler,
}) {
  const stats = useMemo(() => {
    const text = Array.from<Node>(root.childNodes)
      .map((n) => n.textContent)
      .join(" ");
    let words = 0;
    const locale = languages.find((l) => l[0] === data.lang)?.[0] || "en";
    for (const item of new Intl.Segmenter(locale, {
      granularity: "word",
    }).segment(text))
      if (item.isWordLike) words++;
    return [words, Array.from(text).length, Math.ceil(words / 220)];
  }, [root, data.lang]);
  return (
    <div className="writerBar">
      <span>{stats[0].toLocaleString()} words</span>
      <span>{stats[1].toLocaleString()} characters</span>
      <span>{stats[2]} min read</span>
      <div className="grow" />
      <button
        className={ruler ? "chosen" : ""}
        title="Toggle rulers"
        onClick={() => setRuler(!ruler)}
      >
        <Ruler />
      </button>
      <button title="Focus mode" onClick={() => setFocus(!focus)}>
        <Focus />
        {focus ? "Exit focus" : "Focus"}
      </button>
      <button
        title="Zoom out"
        onClick={() => setZoom(Math.max(0.5, zoom - 0.1))}
      >
        <ZoomOut />
      </button>
      <input
        aria-label="Writer zoom"
        type="range"
        min="50"
        max="180"
        step="5"
        value={Math.round(zoom * 100)}
        onChange={(e) => setZoom(+e.target.value / 100)}
      />
      <button
        title="Zoom in"
        onClick={() => setZoom(Math.min(1.8, zoom + 0.1))}
      >
        <ZoomIn />
      </button>
      <button title="Reset zoom" onClick={() => setZoom(1)}>
        {Math.round(zoom * 100)}%
      </button>
    </div>
  );
}
export function Rail({ pages, data, layout, height, el, zoom }) {
  const [start, set] = useState(0);
  const head = Math.min(start, Math.max(0, pages - 5));
  const html = React.useDeferredValue(data.html);
  return (
    <aside className="rail writerRail">
      {pages > 5 && (
        <div className="row">
          <button
            title="Previous pages"
            onClick={() => set(Math.max(0, head - 5))}
          >
            <ChevronLeft />
          </button>
          <small>
            {head + 1}/{pages}
          </small>
          <button
            title="Next pages"
            onClick={() => set(head + 5)}
            disabled={head + 5 >= pages}
          >
            <ChevronRight />
          </button>
        </div>
      )}
      {Array.from({ length: Math.min(5, pages - head) }, (_, i) => {
        const k = i + head;
        return (
          <button
            key={k}
            onClick={() =>
              (el.current.parentElement.scrollTop = k * height * zoom)
            }
          >
            <div
              className="minipage"
              style={{ height: (height * 108) / layout.width, width: 108 }}
            >
              <div
                style={{
                  ...layout,
                  zoom: 108 / layout.width,
                  top: -k * height,
                }}
                dangerouslySetInnerHTML={{ __html: html }}
              />
            </div>
            {k + 1}
          </button>
        );
      })}
    </aside>
  );
}
export function Rulers({ width, height, zoom }) {
  const ticks = (n) =>
    Array.from({ length: Math.floor(n / 96) + 1 }, (_, i) => (
      <span key={i}>{i}</span>
    ));
  return (
    <div
      className="measure"
      style={{ width: width * zoom, "--inch": 96 * zoom + "px" } as any}
    >
      <div>{ticks(width)}</div>
      <div style={{ height: height * zoom }}>{ticks(height)}</div>
    </div>
  );
}
import { ThemePanel } from "./liveTheme";
import { NamedStyles } from "./writerPlus";
export function Studio({
  data,
  update,
  el,
  range,
  cmd,
  sync,
  notice,
  picture,
  choose,
}) {
  const [fill, color] = useState("#3974ce"),
    [shape, setShape] = useState("Rectangle"),
    [label, setLabel] = useState(""),
    [crop, setCrop] = useState([0, 0, 0, 0]),
    [styleName, setName] = useState(""),
    [preset, setPreset] = useState("");
  const [, refreshPictures] = useState(0);
  useEffect(() => setCrop([0, 0, 0, 0]), [picture]);
  const language = languages.findIndex((a) => a[0] === data.lang);
  const lang = Math.max(0, language);
  const letters = languages[lang][2] + (lang > 10 ? languages[2][2] : "");
  function paragraph() {
    const n = range.current?.startContainer;
    let target = (n?.nodeType === 1 ? n : n?.parentElement)?.closest(
      "p,h1,h2,h3,h4,h5,h6,li,div,blockquote,td",
    );
    if (!target || target === el.current || !el.current.contains(target)) {
      notice("Click inside a paragraph first");
      return;
    }
    return target;
  }
  function format(patch) {
    const p = paragraph();
    if (p) {
      Object.assign(p.style, patch);
      sync();
    }
  }
  function character(patch) {
    const r = range.current;
    if (!r || r.collapsed || !el.current.contains(r.commonAncestorContainer))
      return notice("Select text in a paragraph first");
    const contents = r.cloneContents();
    if (contents.querySelector("p,div,li,table,h1,h2,h3"))
      return notice("Select text within one paragraph");
    const span = document.createElement("span");
    Object.assign(span.style, patch);
    span.append(contents);
    cmd("insertHTML", span.outerHTML);
  }
  function graphic() {
    const c = canvas(1000, 340),
      x = c.getContext("2d");
    x.fillStyle = fill;
    x.beginPath();
    if (shape === "Oval") x.ellipse(500, 170, 499, 169, 0, 0, Math.PI * 2);
    else if (shape === "Arrow") {
      x.moveTo(0, 80);
      for (const p of [
        [760, 80],
        [760, 0],
        [1000, 170],
        [760, 340],
        [760, 260],
        [0, 260],
      ])
        x.lineTo(p[0], p[1]);
      x.closePath();
    } else x.roundRect(0, 0, 1000, 340, shape === "Rectangle" ? 8 : 70);
    x.fill();
    x.fillStyle = "#fff";
    x.font = "bold 72px Arial";
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillText(label, shape === "Arrow" ? 410 : 500, 170, 700);
    cmd(
      "insertHTML",
      '<img alt="Graphic" style="width:55%" src="' + c.toDataURL() + '">',
    );
  }
  function transform(turn) {
    if (!picture || !el.current.contains(picture)) return;
    if (turn) {
      rotatePicture(picture, turn * 90);
      return sync();
    }
    const w = picture.naturalWidth,
      h = picture.naturalHeight,
      [l, t, r, b] = crop;
    const cw = (w * (100 - l - r)) / 100,
      ch = (h * (100 - t - b)) / 100;
    const c = canvas(Math.max(1, Math.round(cw)), Math.max(1, Math.round(ch))),
      x = c.getContext("2d");
    x.drawImage(picture, (l * w) / 100, (t * h) / 100, cw, ch, 0, 0, cw, ch);
    picture.src = c.toDataURL();
    picture.removeAttribute("height");
    setCrop([0, 0, 0, 0]);
    sync();
  }
  return (
    <>
      <details>
        <summary onClick={() => refreshPictures((v) => v + 1)}>
          Picture selection
        </summary>
        {Array.from<HTMLImageElement>(
          el.current?.querySelectorAll("img") || [],
        ).map((img, index) => (
          <button
            type="button"
            className="wxPicture"
            data-active={img === picture}
            key={index}
            onClick={() => {
              choose(img);
              img.scrollIntoView({ block: "center" });
            }}
          >
            <img alt="" src={img.src} />
            {img.alt || "Picture " + (index + 1)}
          </button>
        ))}
        {!el.current?.querySelector("img") && (
          <small>No pictures in this document.</small>
        )}
      </details>
      {picture && el.current.contains(picture) && (
        <div className="selectionBox">
          <h3>Picture</h3>
          <label>
            Anchor
            <select
              aria-label="Picture anchor"
              value={picture.dataset.anchor ?? "paragraph"}
              onChange={(e) => {
                picture.dataset.anchor = e.target.value;
                sync();
              }}
            >
              <option value="paragraph">Paragraph</option>
              <option value="page">Page</option>
              <option value="margin">Margin</option>
            </select>
          </label>
          <label>
            Text wrap
            <select
              aria-label="Text wrap"
              value={picture.dataset.flow ?? "square"}
              onChange={(e) => {
                place(
                  picture,
                  (picture.dataset.align === "center" &&
                  ["tight", "square"].includes(e.target.value)
                    ? "left"
                    : picture.dataset.align) ||
                    (picture.style.cssFloat === "right" ? "right" : "left"),
                  e.target.value,
                );
                sync();
              }}
            >
              <option value="square">Square</option>
              <option value="tight">Tight ellipse</option>
              <option value="top">Above and below</option>
              <option value="front">In front of text</option>
              <option value="behind">Behind text</option>
            </select>
          </label>
          <label>
            Gap (mm)
            <input
              aria-label="Picture gap"
              type="number"
              min={0}
              max={50}
              value={picture.dataset.gap ?? 3}
              onChange={(e) => {
                const mm = Math.min(50, Math.max(0, +e.target.value));
                picture.dataset.gap = String(mm);
                if (picture.dataset.flow)
                  place(
                    picture,
                    picture.dataset.align || "left",
                    picture.dataset.flow,
                  );
                else picture.style.margin = mm + "mm";
                sync();
              }}
            />
          </label>
          <small>
            Use left or right wrapping to activate a floating DOCX anchor.
          </small>
          <input
            aria-label="Alt text"
            placeholder="Alt text"
            value={picture.alt}
            onChange={(e) => {
              picture.alt = e.target.value;
              sync();
            }}
          />
          <label>
            Width
            <input
              type="range"
              min="10"
              max="100"
              defaultValue={parseInt(picture.style.width) || 100}
              onChange={(e) => {
                picture.style.width = e.target.value + "%";
                sync();
              }}
            />
          </label>
          <div className="row">
            <button onClick={() => transform(-1)}>Rotate left</button>
            <button onClick={() => transform(1)}>Rotate right</button>
          </div>
          {picture.dataset.drawing ? (
            <small>Use Layout → Edit drawing to change this graphic.</small>
          ) : (
            <details>
              <summary>Crop edges</summary>
              {["Left", "Top", "Right", "Bottom"].map((side, i) => (
                <label key={i}>
                  {side} %
                  <input
                    type="number"
                    value={crop[i]}
                    min="0"
                    max="45"
                    onChange={(e) =>
                      setCrop(
                        crop.map((n, k) =>
                          k === i
                            ? Math.min(45, Math.max(0, +e.target.value))
                            : n,
                        ),
                      )
                    }
                  />
                </label>
              ))}
              <button onClick={() => transform(0)}>Apply crop</button>
            </details>
          )}
          <button onClick={() => choose(null)}>Done editing picture</button>
        </div>
      )}
      <details>
        <summary>Typography & styles</summary>
        <ThemePanel {...{ el, data, update, notice, range }} />
        <NamedStyles {...{ el, range, update, data, notice, paragraph }} />
        <div className="row">
          <button onClick={() => cmd("superscript")}>x²</button>
          <button onClick={() => cmd("subscript")}>x₂</button>
          <button onClick={() => character({ fontVariant: "small-caps" })}>
            Small caps
          </button>
        </div>
        <button
          onClick={() =>
            character({
              fontWeight: "bold",
              color: "#275ea9",
              letterSpacing: "1px",
            })
          }
        >
          Emphasis
        </button>
        <label>
          First line
          <input
            type="number"
            defaultValue="0"
            min="0"
            max="180"
            onChange={(e) => format({ textIndent: +e.target.value + "px" })}
          />
        </label>
        <label>
          Space after
          <input
            type="number"
            defaultValue="12"
            min="0"
            max="120"
            onChange={(e) => format({ marginBottom: +e.target.value + "px" })}
          />
        </label>
        <button
          onClick={() =>
            format({
              fontVariant: "normal",
              textIndent: "0px",
              marginBottom: "12px",
              fontSize: "12pt",
              fontWeight: "400",
              color: "#222222",
            })
          }
        >
          Body text
        </button>
        <button
          onClick={() =>
            format({
              fontSize: "23pt",
              fontWeight: "700",
              marginBottom: "14px",
              color: "#174d86",
            })
          }
        >
          Chapter title
        </button>
        <button
          onClick={() =>
            format({
              fontSize: "11pt",
              fontStyle: "italic",
              marginLeft: "30px",
              color: "#566478",
            })
          }
        >
          Pull quote
        </button>
        <input
          placeholder="Style name"
          value={styleName}
          onChange={(e) => setName(e.target.value)}
        />
        <button
          disabled={!styleName.trim()}
          onClick={() => {
            const p = paragraph();
            if (!p) return;
            const values = {};
            for (const key of [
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
            ])
              values[key] = p.style[key];
            update({
              ...data,
              customStyles: { ...data.customStyles, [styleName]: values },
            });
            setName("");
          }}
        >
          Save paragraph style
        </button>
        {Object.keys(data.customStyles || {}).map((k) => (
          <button key={k} onClick={() => format(data.customStyles[k])}>
            {k}
          </button>
        ))}
        {["hyphens", "widows"].map((k, i) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={!!data[k]}
              onChange={(e) => update({ ...data, [k]: e.target.checked })}
            />
            {i ? "Keep two lines together" : "Auto hyphenation"}
          </label>
        ))}
      </details>
      <details>
        <summary>Graphics</summary>
        <select
          aria-label="Graphic shape"
          value={shape}
          onChange={(e) => setShape(e.target.value)}
        >
          {["Rectangle", "Rounded", "Oval", "Arrow"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <input
          type="color"
          aria-label="Shape fill"
          value={fill}
          onChange={(e) => color(e.target.value)}
        />
        <input
          placeholder="Graphic label"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <button onClick={graphic}>Insert graphic</button>
        <button
          onClick={() =>
            cmd(
              "insertHTML",
              '<div style="border:2px solid ' +
                fill +
                ';padding:14px;margin:12px 0">Edit this text box</div><p><br></p>',
            )
          }
        >
          Insert text box
        </button>
      </details>
      <details>
        <summary>Language & input</summary>
        <select
          aria-label="Document language"
          value={lang}
          onChange={(e) => {
            const i = +e.target.value;
            update({
              ...data,
              lang: languages[i][0],
              font: i > 10 ? scripts[1] : scripts[i - 1] || "Arial",
            });
          }}
        >
          {languages.map(([k, v], i) => (
            <option key={k} value={i}>
              {v}
            </option>
          ))}
        </select>
        {letters && (
          <div
            className="glyphs"
            style={{ fontFamily: lang > 10 ? scripts[1] : scripts[lang - 1] }}
          >
            {Array.from(letters).map((c, i) => (
              <button
                key={i}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() =>
                  cmd(
                    "insertHTML",
                    '<span style="font-family:' +
                      (lang > 10 ? scripts[1] : scripts[lang - 1]) +
                      '">' +
                      c +
                      "</span>",
                  )
                }
              >
                {c}
              </button>
            ))}
          </div>
        )}
        <label>
          Selected digits
          <select
            aria-label="Convert digits"
            value=""
            onChange={(e) => {
              const r = range.current;
              if (!r || r.collapsed) return notice("Select digits first");
              const zero = +e.target.value;
              cmd(
                "insertText",
                r
                  .toString()
                  .replace(/[0-9০-৯०-९꯰-꯹]/gu, (c) =>
                    String.fromCodePoint(
                      zero +
                        (c.codePointAt(0) -
                          (c <= "9"
                            ? 48
                            : c <= "९"
                              ? 2406
                              : c <= "৯"
                                ? 2534
                                : 44016)),
                    ),
                  ),
              );
            }}
          >
            <option value="">Convert to…</option>
            {[48, 2534, 2406, 44016].map((n, i) => (
              <option key={n} value={n}>
                {["Latin", "Bengali", "Devanagari", "Meitei Mayek"][i]}
              </option>
            ))}
          </select>
        </label>
        <button
          onClick={() => {
            const r = range.current;
            if (r && !r.collapsed)
              cmd("insertText", r.toString().normalize("NFC"));
            else notice("Select text to normalize");
          }}
        >
          Normalize Unicode selection
        </button>
        <small>
          Use the Windows keyboard for continuous typing. Hyphenation depends on
          the installed language resources.
        </small>
      </details>
    </>
  );
}
