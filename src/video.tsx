import {PictureTools,useEditorKeys,usePhotoDrop} from "./pictureFormat";
import { at, Effects, grade, Handle, keyed } from "./effects";
import {
  frame,
  dispose,
  listen,
  clipMix,
  ClipSettings,
  importClip,
} from "./clips";
import { Recorder } from "./recorder";
import { uid } from "./model";
import React, { useEffect, useRef, useState } from "react";
import {
  Play,
  Pause,
  ImagePlus,
  Music,
  Trash2,
  Download,
  PanelRight,
  ArrowLeft,
  ArrowRight,
  Undo2,
  Redo2,
} from "lucide-react";
import { scene, bitmap, canvas, dataURL, presets, renderSlide } from "./model";
import { openFile } from "./files";
import { Pick } from "./editors";
const clamp = (x, a, b) => Math.min(b, Math.max(x, a));
function crop(img, ratio, f) {
  let w = Math.min(img.width, img.height * ratio) / f[2],
    h = w / ratio;
  return [
    clamp(f[0] * img.width - w / 2, 0, img.width - w),
    clamp(f[1] * img.height - h / 2, 0, img.height - h),
    w,
    h,
  ];
}
const total = (scenes) => scenes.reduce((a, s) => a + s.duration, 0);
function locate(scenes, t) {
  let i = 0;
  while (i < scenes.length - 1 && t >= scenes[i].duration) {
    t -= scenes[i++].duration;
  }
  return [i, t];
}
const cache = new Map();
async function draw(c, scenes, time, titles: any[] = [], overlays: any[] = []) {
  const [i, elapsed] = locate(scenes, time),
    s = scenes[i],
    w = c.width,
    h = c.height;
  const x = c.getContext("2d");
  async function layer(a, t, opacity = 1, shift = 0) {
    if (!a.video && !cache.has(a.src)) {
      if (cache.size >= 6) cache.delete(cache.keys().next().value);
      cache.set(a.src, bitmap(a.src));
    }
    let img = a.video ? await frame(a, t * a.duration) : await cache.get(a.src);

    let [left, top, cw, ch] = crop(img, w / h, at(a, t));
    x.globalAlpha = opacity;
    x.save();
    if (a.brightness != null || a.contrast != null || a.saturation != null)
      x.filter = grade(a);
    x.drawImage(img, left, top, cw, ch, shift, 0, w, h);
    x.restore();
    if (a.caption) {
      x.save();
      x.fillStyle = "white";
      x.textAlign = "center";
      x.shadowColor = "#000";
      x.shadowBlur = h * 0.012;
      x.font =
        "600 " +
        Math.round(w * 0.045) +
        "px Arial, Noto Sans Meetei Mayek, Noto Sans Bengali, Noto Sans Devanagari, Noto Sans Tamil, Noto Sans Gujarati, Noto Sans Gurmukhi, Noto Sans Kannada, Noto Sans Oriya, Noto Sans Telugu, Noto Sans Malayalam";
      x.fillText(a.caption, w / 2 + shift, h * 0.86, w * 0.92);
      x.restore();
    }
    x.globalAlpha = 1;
  }
  await layer(s, elapsed / s.duration);
  const blend = Math.min(clamp(+s.blend || 0.6, 0.1, 3), s.duration / 2);
  if (
    i < scenes.length - 1 &&
    elapsed > s.duration - blend &&
    s.transition !== "Cut"
  ) {
    let a = (elapsed - s.duration + blend) / blend;
    const effect = s.transition;
    const f = s.transitionEase ? a * a * (3 - 2 * a) : a;
    x.save();
    try {
      if (effect === "Dip to black" || effect === "Dip to white") {
        if (f >= 0.5) await layer(scenes[i + 1], 0);
        x.globalAlpha = 1 - Math.abs(2 * f - 1);
        x.fillStyle = effect === "Dip to black" ? "black" : "white";
        x.fillRect(0, 0, w, h);
      } else if (effect === "Zoom through") {
        x.translate(w / 2, h / 2);
        x.scale(1.35 - 0.35 * f, 1.35 - 0.35 * f);
        x.translate(-w / 2, -h / 2);
        await layer(scenes[i + 1], 0, f);
      } else if (
        ["Wipe right", "Wipe up", "Iris", "Blinds", "Curtain"].includes(effect)
      ) {
        x.beginPath();
        if (effect === "Iris")
          x.arc(w / 2, h / 2, (Math.hypot(w, h) * f) / 2, 0, 2 * Math.PI);
        if (effect === "Wipe right") x.rect(0, 0, w * f, h);
        if (effect === "Wipe up") x.rect(0, h * (1 - f), w, h * f);
        if (effect === "Curtain") x.rect((w * (1 - f)) / 2, 0, w * f, h);
        if (effect === "Blinds")
          for (let j = 0; j < 10; j++) x.rect((w * j) / 10, 0, (w * f) / 10, h);
        x.clip();
        await layer(scenes[i + 1], 0);
      } else
        await layer(
          scenes[i + 1],
          0,
          effect === "Slide" ? 1 : f,
          effect === "Slide" ? (1 - f) * w : 0,
        );
    } finally {
      x.restore();
    }
  }
  for (const a of overlays) {
    if (time < a.start || time >= a.start + a.duration) continue;
    const video = await frame(a, time - a.start);
    x.save();
    x.globalAlpha = a.opacity;
    const width = (w * a.scale) / 100,
      height = (width * video.height) / video.width;
    x.drawImage(
      keyed(video, a),
      (w * a.x) / 100,
      (h * a.y) / 100,
      width,
      height,
    );
    x.restore();
  }
  for (const t of titles) {
    if (time < t.start || time >= t.start + t.duration) continue;
    x.save();
    x.fillStyle = t.color;
    x.shadowColor = "#000";
    x.shadowBlur = h * 0.015;
    x.textAlign = "center";
    x.font =
      "bold " +
      Math.round((w * t.size) / 100) +
      "px Arial, Noto Sans Meetei Mayek, Noto Sans Bengali, Noto Sans Devanagari, Noto Sans Tamil, Noto Sans Gujarati, Noto Sans Gurmukhi, Noto Sans Kannada, Noto Sans Oriya, Noto Sans Telugu, Noto Sans Malayalam";
    x.fillText(t.text, w / 2, (h * t.y) / 100, w * 0.94);
    x.restore();
  }
}
function Framing({ img, ratio, s, change }) {
  const drag = useRef<any>(null),
    [front, raise] = useState(1);
  return (
    <>
      <div
        className="frames"
        style={{
          aspectRatio: img.width / img.height,
          width: "min(100cqw," + (100 * img.width) / img.height + "cqh)",
          height: "auto",
        }}
      >
        <img src={s.src} />
        {s.frames.map((f, i) => {
          let [x, y, w, h] = crop(img, ratio, f);
          return (
            <div
              key={i}
              style={{
                zIndex: i === front ? 2 : 1,
                left: (x / img.width) * 100 + "%",
                top: (y / img.height) * 100 + "%",
                width: (w / img.width) * 100 + "%",
                height: (h / img.height) * 100 + "%",
                color: i ? "#fe4545" : "#16ee98",
              }}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.preventDefault();
                raise(i);
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = {
                  left: e.clientX,
                  top: e.clientY,
                  resize: e.target !== e.currentTarget,
                };
              }}
              onPointerUp={() => (drag.current = null)}
              onPointerCancel={() => (drag.current = null)}
              onLostPointerCapture={() => (drag.current = null)}
              onPointerMove={(e) => {
                let d = drag.current;
                if (!d || !e.buttons) return;
                let b = e.currentTarget.parentElement!.getBoundingClientRect();
                let dx = (e.clientX - d.left) / b.width,
                  dy = (e.clientY - d.top) / b.height;
                d.left = e.clientX;
                d.top = e.clientY;
                let next = d.resize
                  ? [f[0], f[1], clamp(f[2] - dx * 4, 1, 6)]
                  : [
                      clamp((x + w / 2) / img.width + dx, 0, 1),
                      clamp((y + h / 2) / img.height + dy, 0, 1),
                      f[2],
                    ];
                change({
                  motion: "Custom",
                  frames: s.frames.map((a, j) => (j === i ? next : a)),
                });
              }}
            >
              <b style={{ top: i ? "auto" : 0, bottom: i ? 0 : "auto" }}>
                {i ? "End" : "Start"}
              </b>
              <i />
            </div>
          );
        })}
      </div>
      <div className="pickframe">
        <button className={!front ? "chosen" : ""} onClick={() => raise(0)}>
          Start
        </button>
        <button className={front ? "chosen" : ""} onClick={() => raise(1)}>
          End
        </button>
      </div>
    </>
  );
}
export default function Video({ data, update, idx, index, notice, name }) {
  const { scenes, ratio, music } = data,
    s = scenes[idx],
    length = total(scenes),
    aspect = ratio === "16:9" ? 16 / 9 : ratio === "9:16" ? 9 / 16 : 1;
  const [playing, play] = useState(false),
    [time, set] = useState(0),
    [editing, edit] = useState(false),
    [img, image] = useState<any>(),
    [quality, qualitySet] = useState(1080),
    [progress, report] = useState(-1),
    [panel, toggle] = useState(true);
  const [layerIndex, setLayer] = useState(0);
  const overlays = data.overlays ?? [],
    overlay = overlays[layerIndex];
  useEffect(() => {
    dispose(new Set([...scenes, ...overlays].map((s) => s.id)));
  }, [data]);
  const patch = (o) =>
    update({
      ...data,
      overlays: overlays.map((a, i) => (i === layerIndex ? { ...a, ...o } : a)),
    });
  function split() {
    const part = time - total(scenes.slice(0, idx));
    if (part < 0.1 || part > s.duration - 0.1)
      return notice("Move the playhead inside the clip before splitting");
    const copy = [...scenes];
    const fraction = part / s.duration,
      mid = at(s, fraction);
    const keys = s.keys || [];
    copy.splice(
      idx,
      1,
      {
        ...s,
        frames: [s.frames[0], mid],
        endEase: keys.find((k) => k.time >= fraction)?.ease ?? s.endEase,
        keys: keys
          .filter((k) => k.time < fraction)
          .map((k) => ({ ...k, time: k.time / fraction })),
        duration: part,
        transition: "Cut",
      },
      {
        ...s,
        id: uid(),
        frames: [mid, s.frames[1]],
        keys: keys
          .filter((k) => k.time > fraction)
          .map((k) => ({ ...k, time: (k.time - fraction) / (1 - fraction) })),
        duration: s.duration - part,
        trim: s.trim + part * s.rate,
      },
    );
    play(false);
    update({ ...data, scenes: copy });
    index(idx + 1);
  }
  const waiting = useRef<any>(null),
    busy = useRef(false);
  async function renderLatest() {
    if (busy.current) return;
    busy.current = true;
    try {
      while (waiting.current) {
        const next = waiting.current;
        waiting.current = null;
        await next();
      }
    } catch (e) {
      notice(String(e));
    } finally {
      busy.current = false;
    }
  }
  const [wave, waveSet] = useState<number[]>([]);
  const [titleIndex, selectTitle] = useState(0);
  const titles = data.titles ?? [],
    title = titles[titleIndex];
  const updateTitle = (o) =>
    update({
      ...data,
      titles: titles.map((a, i) => (i === titleIndex ? { ...a, ...o } : a)),
    });
  const voice = useRef<HTMLAudioElement>(null);
  const preview = useRef<HTMLCanvasElement>(null),
    audio = useRef<HTMLAudioElement>(null),
    stop = useRef(false),
    drag = useRef(0);
  const change = (o) =>
    update({
      ...data,
      scenes: scenes.map((a, i) => (idx === i ? { ...a, ...o } : a)),
    });
  function seek(t) {
    set(t);
    index(locate(scenes, t)[0]);
  }
  function jump(i) {
    play(false);
    edit(false);
    index(i);
    set(total(scenes.slice(0, i)));
  }
  useEffect(() => {
    if (s) {
      image(null);
      bitmap(s.src)
        .then(image)
        .catch(() => notice("Cannot open image"));
    }
  }, [s?.src]);
  useEffect(() => {
    const target = preview.current;
    if (s && target && !editing && progress < 0) {
      waiting.current = () =>
        draw(target, scenes, Math.min(time, length), data.titles, overlays);
      renderLatest();
    }
  }, [time, data, editing, idx, progress < 0]);
  useEffect(
    () => () => {
      waiting.current = null;
      cache.clear();
      dispose();
    },
    [],
  );
  useEffect(() => {
    if (!music) return;
    let active = true;
    const ac = new AudioContext();
    fetch(music)
      .then((r) => r.arrayBuffer())
      .then((b) => ac.decodeAudioData(b))
      .then((buffer) => {
        const channel = buffer.getChannelData(0);
        if (active)
          waveSet(
            Array.from({ length: 220 }, (_, k) => {
              let peak = 0;
              for (
                let i = Math.floor((channel.length * k) / 220);
                i < (channel.length * (k + 1)) / 220;
                i += 24
              )
                peak = Math.max(peak, Math.abs(channel[i]));
              return peak;
            }),
          );
      })
      .catch(() => notice("Use a valid MP3 or WAV file"))
      .finally(() => ac.close());
    return () => {
      active = false;
    };
  }, [music]);
  useEffect(() => {
    if (audio.current) audio.current.volume = data.volume ?? 1;
  }, [music, data.volume]);
  useEffect(() => {
    if (!playing) return;
    let start = performance.now() - time * 1000,
      frame;
    const a = audio.current;
    if (a) {
      a.currentTime = time % (a.duration || Infinity);
      a.play().catch(() => notice("Cannot play audio"));
    }
    const stopClips = listen(data, time);
    const v = voice.current;
    let started = false;
    function tick() {
      let t = (performance.now() - start) / 1000;
      if (v && !started && t >= (data.offset ?? 0)) {
        started = true;
        v.currentTime = t - (data.offset ?? 0);
        v.play().catch(() => notice("Cannot play narration"));
      }
      if (t >= length) {
        play(false);
        seek(0);
        return;
      }
      seek(t);
      frame = requestAnimationFrame(tick);
    }
    tick();
    return () => {
      cancelAnimationFrame(frame);
      stopClips?.();
      a?.pause();
      v?.pause();
    };
  }, [playing, length, data.narration, data.offset]);
  useEffect(() => {
    if (voice.current) voice.current.volume = data.gain ?? 1;
  }, [data.narration, data.gain]);
  async function add(files) {
    try {
      let list = [];
      for (let f of files) {
        if (/\.(mp4|webm)$/i.test(f.name)) list.push(await importClip(f));
        else if (f.name.toLowerCase().endsWith(".pptx")) {
          for (const a of (await openFile(f)).data)
            list.push(scene(await renderSlide(a,true), "Static"));
        } else {
          let src = await dataURL(f);
          await bitmap(src);
          list.push(scene(src, list.length % 2 ? "Zoom out" : "Zoom in"));
        }
      }
      update({ ...data, scenes: [...scenes, ...list] });
      jump(scenes.length);
    } catch (e) {
      notice(String(e));
    }
  }
  function reorder(a, b) {
    if (a === b) return;
    let copy = [...scenes];
    copy.splice(b, 0, ...copy.splice(a, 1));
    update({ ...data, scenes: copy });
    set(total(copy.slice(0, b)));
    index(b);
    play(false);
  }
  async function encode() {
    if (!window.office) {
      notice("MP4 export requires the Windows desktop app.");
      return;
    }
    play(false);
    edit(false);
    stop.current = false;
    report(0);
    const frameCount = Math.round(length * 30);
    try {
      let musicBytes = music
        ? new Uint8Array(await (await fetch(music)).arrayBuffer())
        : null;
      const narration = data.narration
        ? new Uint8Array(await (await fetch(data.narration)).arrayBuffer())
        : null;
      if (
        !(await window.office.begin(
          name,
          musicBytes,
          data.volume ?? 1,
          narration,
          data.gain ?? 1,
          data.offset ?? 0,
          await clipMix(data, length),
          frameCount,
        ))
      )
        return;
      const c = canvas(
        aspect > 1 ? (quality * 16) / 9 : quality,
        aspect < 1 ? (quality * 16) / 9 : quality,
      );
      for (let i = 0; i < frameCount && !stop.current; i++) {
        await draw(c, scenes, i / 30, data.titles, overlays);
        const b = await new Promise<Blob>((ok) =>
          c.toBlob(ok, "image/jpeg", 0.96),
        );
        await window.office.frame(new Uint8Array(await b.arrayBuffer()));
        report((i + 1) / frameCount);
      }
      await window.office.end(stop.current);
      notice(stop.current ? "Export cancelled" : "MP4 saved");
    } catch (e) {
      await window.office.end(true);
      notice(String(e));
    } finally {
      report(-1);
    }
  }
  const photos=usePhotoDrop(files=>{if(progress<0)return add(files)},notice);
  useEditorKeys(e=>{
    if(!s||progress>=0||e.ctrlKey||e.altKey||e.metaKey||(e.target as HTMLElement).closest("input,textarea,select,[contenteditable=true],button"))return;
    if(e.code==="Space"){e.preventDefault();edit(false);if(time>=length)seek(0);play(!playing)}
    if(e.key==="ArrowLeft"||e.key==="ArrowRight"){
      e.preventDefault(); jump(Math.min(scenes.length-1,Math.max(0,idx+(e.key==="ArrowLeft"?-1:1))));
    }
  });
  const importButton = (
    <Pick
      multiple
      accept="image/png,image/jpeg,image/webp,.pptx,.mp4,.webm"
      onFiles={add}
    >
      <ImagePlus />
      Add media
    </Pick>
  );
  return (
    <>
      {photos}
      <div className="tools">
        {importButton}
        {s&&!s.video&&progress<0&&<PictureTools src={s.src} apply={src=>{play(false);change({src})}}/>}
        <Recorder
          notice={notice}
          pause={() => play(false)}
          save={(take) => {
            if (take.clip) {
              update({ ...data, scenes: [...scenes, take.clip] });
              jump(scenes.length);
            } else if (
              !data.narration ||
              window.confirm("Replace existing narration?")
            )
              update({ ...data, ...take });
          }}
        />
        {s && (
          <Pick
            accept=".mp4,.webm"
            onFiles={async ([file]) => {
              try {
                play(false);
                const clip = await importClip(file);
                setLayer(overlays.length);
                update({
                  ...data,
                  overlays: [
                    ...overlays,
                    {
                      ...clip,
                      start: Math.min(time, length - 0.1),
                      scale: 32,
                      x: 64,
                      y: 5,
                      opacity: 1,
                    },
                  ],
                });
              } catch (e) {
                notice(String(e));
              }
            }}
          >
            + Overlay
          </Pick>
        )}
        <Pick
          accept=".wav,.mp3"
          onFiles={async ([f]) =>
            update({ ...data, music: await dataURL(f), track: f.name })
          }
        >
          <Music />
          Music
        </Pick>
        <Pick
          accept=".wav,.mp3"
          onFiles={async ([f]) =>
            update({
              ...data,
              narration: await dataURL(f),
              voiceName: f.name,
              offset: 0,
            })
          }
        >
          Narration
        </Pick>
        <button
          disabled={!s}
          onClick={() => {
            play(false);
            edit(false);
            selectTitle(titles.length);
            update({
              ...data,
              titles: [
                ...titles,
                {
                  text: "Title",
                  start: Math.floor(time),
                  duration: 3,
                  size: 6,
                  color: "#ffffff",
                  y: 35,
                },
              ],
            });
          }}
        >
          + Title
        </button>
        <button
          title="Undo timeline change (Ctrl+Z)"
          aria-label="Undo timeline change"
          onClick={() =>
            window.dispatchEvent(
              new KeyboardEvent("keydown", { key: "z", ctrlKey: true }),
            )
          }
        >
          <Undo2 size={15} />
        </button>
        <button
          title="Redo timeline change (Ctrl+Y)"
          aria-label="Redo timeline change"
          onClick={() =>
            window.dispatchEvent(
              new KeyboardEvent("keydown", { key: "y", ctrlKey: true }),
            )
          }
        >
          <Redo2 size={15} />
        </button>
        <select
          value={ratio}
          onChange={(e) => update({ ...data, ratio: e.target.value })}
        >
          <option>16:9</option>
          <option>9:16</option>
          <option>1:1</option>
        </select>
        <div className="grow" />
        <select value={quality} onChange={(e) => qualitySet(+e.target.value)}>
          <option value="2160">4K · 2160p</option>
          <option value="1080">1080p</option>
          <option value="720">720p</option>
        </select>
        <button className="primary" disabled={!s} onClick={encode}>
          <Download />
          Export MP4
        </button>
        <button title="Inspector" onClick={() => toggle(!panel)}>
          <PanelRight />
        </button>
      </div>
      {!s ? (
        <div className="empty">
          <h2>Create a slideshow</h2>
          {importButton}
        </div>
      ) : (
        <>
          <div className="studio">
            <div className="movie">
              <div className="screen">
                {editing && img ? (
                  <Framing {...{ img, s, ratio: aspect, change }} />
                ) : (
                  <canvas
                    ref={preview}
                    width={aspect > 1 ? 960 : 540}
                    height={aspect < 1 ? 960 : 540}
                  />
                )}
              </div>
              <div className="row">
                <button
                  title="Play or pause"
                  onClick={() => {
                    edit(false);
                    if (time >= length) seek(0);
                    play(!playing);
                  }}
                >
                  {playing ? <Pause /> : <Play />}
                </button>
                {time.toFixed(1)}s
                <input
                  type="range"
                  min="0"
                  max={length}
                  step=".0333"
                  value={time}
                  onChange={(e) => {
                    edit(false);
                    play(false);
                    seek(+e.target.value);
                  }}
                />
                {length}s
              </div>
            </div>
            {panel && (
              <aside className="panel">
                {s.video && (
                  <>
                    <h3>Clip</h3>
                    <small>{s.name}</small>
                    <ClipSettings
                      a={s}
                      patch={(o) => {
                        jump(idx);
                        change(o);
                      }}
                    />
                    <button className="chosen" onClick={split}>
                      Split at playhead
                    </button>
                  </>
                )}
                <Effects
                  a={s}
                  change={change}
                  t={(time - total(scenes.slice(0, idx))) / s.duration}
                  seek={(t) => {
                    play(false);
                    edit(false);
                    set(total(scenes.slice(0, idx)) + t * s.duration);
                  }}
                />
                <h3>Ken Burns</h3>
                <label>
                  Motion
                  <select
                    aria-label="Motion"
                    value={s.motion}
                    onChange={(e) =>
                      change({
                        motion: e.target.value,
                        frames: presets[e.target.value],
                        keys: [],
                      })
                    }
                  >
                    {Object.keys(presets).map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                    <option disabled>Custom</option>
                  </select>
                </label>
                <button
                  className="chosen"
                  onClick={() => {
                    play(false);
                    edit(!editing);
                  }}
                >
                  {editing ? "Done" : "Edit frames"}
                </button>
                {editing &&
                  s.frames.map((f, i) => (
                    <label key={i}>
                      {i ? "End" : "Start"} zoom
                      <input
                        type="range"
                        min="1"
                        max="6"
                        step=".05"
                        value={f[2]}
                        onChange={(e) =>
                          change({
                            motion: "Custom",
                            frames: s.frames.map((a, j) =>
                              i === j ? [a[0], a[1], +e.target.value] : a,
                            ),
                          })
                        }
                      />
                    </label>
                  ))}
                <label>
                  Smooth easing
                  <input
                    type="checkbox"
                    checked={s.smooth}
                    onChange={(e) => change({ smooth: e.target.checked })}
                  />
                </label>
                <label>
                  Seconds
                  <input
                    aria-label="Seconds"
                    type="number"
                    readOnly={!!s.video}
                    min="1"
                    max={s.video ? s.sourceDuration * 2 : 120}
                    value={s.duration}
                    onChange={(e) => {
                      jump(idx);
                      change({ duration: clamp(+e.target.value, 1, 120) });
                    }}
                  />
                </label>
                <label>
                  Transition
                  <select
                    aria-label="Transition"
                    value={s.transition}
                    onChange={(e) => change({ transition: e.target.value })}
                  >
                    <option>Dissolve</option>
                    <option>Slide</option>
                    {[
                      "Wipe right",
                      "Wipe up",
                      "Iris",
                      "Blinds",
                      "Curtain",
                      "Dip to black",
                      "Dip to white",
                      "Zoom through",
                    ].map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                    <option>Cut</option>
                  </select>
                </label>
                {s.transition !== "Cut" && (
                  <label>
                    Transition duration ({(s.transitionDuration ?? 0.6).toFixed(1)}s)
                    <input
                      type="range"
                      aria-label="Transition duration"
                      min="0.2"
                      max="3"
                      step="0.1"
                      value={s.transitionDuration ?? 0.6}
                      onChange={(e) =>
                        change({ transitionDuration: Number(e.target.value) })
                      }
                    />
                  </label>
                )}
                {s.transition !== "Cut" && idx < scenes.length - 1 && (
                  <>
                    <label>
                      Blend seconds
                      <input
                        aria-label="Blend seconds"
                        type="number"
                        min=".1"
                        max="3"
                        step=".1"
                        value={s.blend ?? 0.6}
                        onChange={(e) =>
                          change({ blend: clamp(+e.target.value, 0.1, 3) })
                        }
                      />
                    </label>
                    <label>
                      Ease transition
                      <input
                        type="checkbox"
                        checked={!!s.transitionEase}
                        onChange={(e) =>
                          change({ transitionEase: e.target.checked })
                        }
                      />
                    </label>
                    <small>Blend capped at half the scene length.</small>
                    <button
                      onClick={() => {
                        edit(false);
                        seek(
                          total(scenes.slice(0, idx + 1)) -
                            Math.min(s.blend ?? 0.6, s.duration / 2) / 2,
                        );
                        play(false);
                      }}
                    >
                      Show midpoint
                    </button>
                  </>
                )}
                <textarea
                  placeholder="Add a caption"
                  value={s.caption}
                  onChange={(e) => change({ caption: e.target.value })}
                />
                <div className="row">
                  <button
                    title="Earlier"
                    disabled={!idx}
                    onClick={() => reorder(idx, idx - 1)}
                  >
                    <ArrowLeft />
                  </button>
                  <button
                    title="Later"
                    disabled={idx === scenes.length - 1}
                    onClick={() => reorder(idx, idx + 1)}
                  >
                    <ArrowRight />
                  </button>
                  <button
                    title="Delete scene"
                    onClick={() => {
                      update({
                        ...data,
                        scenes: scenes.filter((_, i) => i !== idx),
                      });
                      jump(Math.max(0, idx - 1));
                    }}
                  >
                    <Trash2 />
                  </button>
                </div>
              </aside>
            )}
          </div>
          <div className="timeline">
            {scenes.map((a, i) => (
              <button
                key={i}
                className={idx === i ? "chosen" : ""}
                draggable
                onDragStart={() => (drag.current = i)}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.currentTarget.style.outline = "2.5px solid #1972ec";
                  e.currentTarget.style.outlineOffset = "-2px";
                }}
                onDragLeave={(e) => {
                  e.currentTarget.style.outline = "";
                  e.currentTarget.style.outlineOffset = "";
                }}
                onDragEnd={(e) => {
                  e.currentTarget.parentElement
                    ?.querySelectorAll("button")
                    .forEach((b) => {
                      b.style.outline = "";
                      b.style.outlineOffset = "";
                    });
                }}
                onDrop={(e) => {
                  e.currentTarget.style.outline = "";
                  e.currentTarget.style.outlineOffset = "";
                  if (!e.dataTransfer.files.length) reorder(drag.current, i);
                }}
                onClick={() => jump(i)}
              >
                {[true, false].map((left) => (
                  <Handle
                    key={String(left)}
                    left={left}
                    a={a}
                    commit={(patch) => {
                      jump(i);
                      update({
                        ...data,
                        scenes: scenes.map((v, k) =>
                          k === i ? { ...v, ...patch } : v,
                        ),
                      });
                    }}
                  />
                ))}
                <img draggable={false} src={a.src} />
                {i + 1} · {Number(a.duration.toFixed(2))}s
              </button>
            ))}
          </div>
        </>
      )}
      {overlay && (
        <div className="track overlays">
          <select
            aria-label="Overlay clip"
            value={layerIndex}
            onChange={(e) => {
              setLayer(+e.target.value);
              play(false);
              seek(Math.min(length, overlays[+e.target.value].start));
            }}
          >
            {overlays.map((a, i) => (
              <option key={i} value={i}>
                V{i + 2} · {a.name}
              </option>
            ))}
          </select>
          {["start", "x", "y", "scale", "opacity"].map((k, i) => (
            <label key={k}>
              {["Start (s)", "X %", "Y %", "Width %", "Opacity"][i]}{" "}
              <input
                type="number"
                step=".1"
                value={Number(overlay[k].toFixed(2))}
                onChange={(e) =>
                  patch({
                    [k]: clamp(
                      +e.target.value,
                      [0, 0, 0, 1, 0][i],
                      [length, 99, 99, 100, 1][i],
                    ),
                  })
                }
              />
            </label>
          ))}
          <label>
            <input
              type="checkbox"
              checked={!!overlay.green}
              onChange={(e) => patch({ green: e.target.checked })}
            />
            Green screen
          </label>
          {overlay.green && (
            <label>
              Threshold
              <input
                type="range"
                value={overlay.threshold ?? 45}
                max={200}
                onChange={(e) => patch({ threshold: +e.target.value })}
              />
            </label>
          )}
          <ClipSettings a={overlay} patch={patch} />
          <button
            title="Delete overlay"
            onClick={() => {
              update({
                ...data,
                overlays: overlays.filter((_, i) => i !== layerIndex),
              });
              setLayer(0);
            }}
          >
            <Trash2 />
          </button>
        </div>
      )}
      {title && (
        <div className="track titles">
          <select
            aria-label="Title clip"
            value={titleIndex}
            onChange={(e) => {
              selectTitle(+e.target.value);
              play(false);
              seek(Math.min(length, titles[+e.target.value].start));
            }}
          >
            {titles.map((a, i) => (
              <option key={i} value={i}>
                Title {i + 1}
              </option>
            ))}
          </select>
          <input
            className="grow"
            aria-label="Overlay text"
            value={title.text}
            onChange={(e) => updateTitle({ text: e.target.value })}
          />
          {["start", "duration", "size", "y"].map((k, i) => (
            <label key={k}>
              {["Start (s)", "Length (s)", "Size %", "Y %"][i]}{" "}
              <input
                type="number"
                step=".1"
                value={title[k]}
                onChange={(e) =>
                  updateTitle({
                    [k]: clamp(
                      +e.target.value,
                      [0, 0.1, 1, 1][i],
                      [length, Math.max(1, length), 30, 100][i],
                    ),
                  })
                }
              />
            </label>
          ))}
          <input
            type="color"
            value={title.color}
            onChange={(e) => updateTitle({ color: e.target.value })}
          />
          <button
            title="Delete title"
            onClick={() => {
              update({
                ...data,
                titles: titles.filter((_, i) => i !== titleIndex),
              });
              selectTitle(0);
            }}
          >
            <Trash2 />
          </button>
        </div>
      )}
      {data.narration && (
        <div className="track voice">
          <b>Narration</b>
          <span>{data.voiceName}</span>
          <div className="grow" />
          <label>
            Start (s){" "}
            <input
              type="number"
              min="0"
              step=".1"
              value={data.offset ?? 0}
              onChange={(e) =>
                update({ ...data, offset: clamp(+e.target.value, 0, length) })
              }
            />
          </label>
          Volume
          <input
            type="range"
            min="0"
            max="1"
            step=".01"
            value={data.gain ?? 1}
            onChange={(e) => update({ ...data, gain: +e.target.value })}
          />
          <audio ref={voice} src={data.narration} />
          <button
            title="Remove narration"
            onClick={() => update({ ...data, narration: null })}
          >
            <Trash2 />
          </button>
        </div>
      )}
      {music && (
        <div className="track">
          <Music />
          {data.track}
          <svg
            className="grow"
            viewBox="0 0 660 32"
            preserveAspectRatio="none"
            height="32"
          >
            {wave.map((v, i) => (
              <rect
                key={i}
                x={3 * i}
                width="2"
                y={15 - v * 14}
                height={2 + v * 28}
                fill="currentColor"
              />
            ))}
          </svg>
          Volume
          <input
            type="range"
            min="0"
            max="1"
            step=".01"
            value={data.volume ?? 1}
            onChange={(e) => update({ ...data, volume: +e.target.value })}
          />
          <audio ref={audio} loop src={music} />
          <button
            title="Remove music"
            onClick={() => update({ ...data, music: null })}
          >
            <Trash2 />
          </button>
        </div>
      )}
      {progress >= 0 && (
        <div className="shade">
          <div className="dialog">
            <h3>Rendering MP4 · {Math.round(progress * 100)}%</h3>
            <progress value={progress} max="1" />
            <button onClick={() => (stop.current = true)}>Cancel</button>
          </div>
        </div>
      )}
    </>
  );
}
