import React from "react";
import { scene, canvas, dataURL, uid } from "./model";
const players = new Map<string, Promise<HTMLVideoElement>>();
function waitMedia(v: HTMLVideoElement, event: string) {
  return new Promise<void>((resolve, reject) => {
    const finish = () => {
      clearTimeout(timer);
      v.removeEventListener(event, ok);
      v.removeEventListener("error", fail);
    };
    const ok = () => {
        finish();
        resolve();
      },
      fail = () => {
        finish();
        reject(
          Error(
            "Video could not be decoded. Choose a compatible MP4 or WebM clip.",
          ),
        );
      };
    const timer = setTimeout(fail, 12000);
    v.addEventListener(event, ok);
    v.addEventListener("error", fail);
  });
}
export function dispose(keep = new Set<string>()) {
  for (const [id, v] of players) {
    if (keep.has(id)) continue;
    players.delete(id);
    v.then((p) => {
      p.pause();
      URL.revokeObjectURL(p.src);
      p.removeAttribute("src");
      p.load();
    }).catch(() => {});
  }
}
async function player(src: string) {
  const blob = await (await fetch(src)).blob();
  const v = document.createElement("video");
  v.muted = true;
  v.preload = "auto";
  v.playsInline = true;
  const ready = waitMedia(v, "loadeddata");
  v.src = URL.createObjectURL(blob);
  try {
    await ready;
  } catch (e) {
    URL.revokeObjectURL(v.src);
    throw e;
  }
  v.width = v.videoWidth;
  v.height = v.videoHeight;
  return v;
}
export async function frame(a, t) {
  if (!players.has(a.id)) players.set(a.id, player(a.video));
  const v = await players.get(a.id);
  const pos = Math.max(
    0,
    Math.min(v.duration - 0.002, (a.trim ?? 0) + t * (a.rate ?? 1)),
  );
  if (v.seeking || Math.abs(v.currentTime - pos) > 0.001) {
    const ready = waitMedia(v, "seeked");
    v.currentTime = pos;
    await ready;
  }
  return v;
}
export async function importClip(
  file: File,
  posterOnly = false,
  recordedSeconds = 0,
) {
  const video = await dataURL(file),
    id = uid();
  const v = await frame({ video, id }, 0);
  // A streamed WebM often omits the duration header.
  const length = Number.isFinite(v.duration) ? v.duration : recordedSeconds;
  if (!isFinite(length) || length < 0.1)
    throw Error("Video needs a known duration of at least 0.1 seconds.");
  const poster = canvas(
    320,
    Math.max(1, Math.round((320 * v.height) / v.width)),
  );
  poster.getContext("2d").drawImage(v, 0, 0, poster.width, poster.height);
  if (posterOnly) dispose(new Set([...players.keys()].filter((k) => k !== id)));
  return {
    ...scene(poster.toDataURL("image/jpeg"), "Static"),
    video,
    id,
    sourceDuration: length,
    trim: 0,
    rate: 1,
    level: 1,
    duration: length,
    transition: "Cut",
    name: file.name,
  };
}
export function ClipSettings({ a, patch }) {
  const max = (a.sourceDuration - a.trim) / a.rate;
  return (
    <>
      <label>
        Trim in (s)
        <input
          type="number"
          min="0"
          step=".1"
          value={a.trim}
          onChange={(e) => {
            const trim = Math.max(
              0,
              Math.min(a.sourceDuration - 0.1 * a.rate, +e.target.value),
            );
            const end = a.trim + a.duration * a.rate;
            patch({ trim, duration: Math.max(0.1, (end - trim) / a.rate) });
          }}
        />
      </label>
      <label>
        Trim out (s)
        <input
          type="number"
          step=".1"
          value={Number((a.trim + a.duration * a.rate).toFixed(3))}
          onChange={(e) =>
            patch({
              duration: Math.min(
                max,
                Math.max(0.1, (+e.target.value - a.trim) / a.rate),
              ),
            })
          }
        />
      </label>
      <label>
        Speed
        <select
          value={a.rate}
          onChange={(e) =>
            patch({
              duration: (a.duration * a.rate) / +e.target.value,
              rate: +e.target.value,
            })
          }
        >
          {[0.5, 1, 1.5, 2].map((v) => (
            <option
              key={v}
              value={v}
              disabled={(a.duration * a.rate) / v < 0.1}
            >
              {v}×
            </option>
          ))}
        </select>
      </label>
      <label>
        Clip audio
        <input
          type="range"
          min="0"
          max="1"
          step=".01"
          value={a.level}
          onChange={(e) => patch({ level: +e.target.value })}
        />
      </label>
    </>
  );
}
export function timedClips(data) {
  let start = 0;
  const clips = data.scenes.map((a) => {
    const item = { ...a, start };
    start += a.duration;
    return item;
  });
  return clips
    .concat(data.overlays ?? [])
    .filter((a) => a.video && a.level > 0 && a.start < start);
}
async function schedule(
  context: BaseAudioContext,
  clips,
  from,
  stopped = () => false,
) {
  const decoded = new Map();
  for (const a of clips) {
    if (a.start + a.duration <= from || stopped()) continue;
    if (!decoded.has(a.video)) {
      const bytes = await (await fetch(a.video)).arrayBuffer();
      try {
        decoded.set(a.video, await context.decodeAudioData(bytes));
      } catch {
        continue;
      }
    }
    const source = context.createBufferSource(),
      volume = context.createGain();
    source.buffer = decoded.get(a.video);
    source.playbackRate.value = a.rate;
    volume.gain.value = a.level;
    source.connect(volume).connect(context.destination);
    const elapsed = Math.max(0, from + context.currentTime - a.start);
    if (stopped() || elapsed >= a.duration) continue;
    source.start(
      Math.max(context.currentTime, a.start - from),
      a.trim + elapsed * a.rate,
      (a.duration - elapsed) * a.rate,
    );
  }
  return decoded.size;
}
export function listen(data, time) {
  const clips = timedClips(data);
  if (!clips.length) return;
  const ac = new AudioContext();
  let done = false;
  schedule(ac, clips, time, () => done).catch(() => {});
  return () => {
    done = true;
    ac.close();
  };
}
export async function clipMix(data, length) {
  const clips = timedClips(data);
  if (!clips.length) return null;
  const rate = 44100;
  const context = new OfflineAudioContext(2, Math.ceil(rate * length), rate);
  if (!(await schedule(context, clips, 0))) return null;
  const audio = await context.startRendering(),
    bytes = new Uint8Array(44 + audio.length * 4);
  const view = new DataView(bytes.buffer);
  const put = (i, n) => view.setUint32(i, n, true);
  const text = (i, s) => bytes.set(new TextEncoder().encode(s), i);
  text(0, "RIFF");
  put(4, bytes.length - 8);
  text(8, "WAVEfmt ");
  put(16, 16);
  put(20, 0x20001);
  put(24, rate);
  put(28, rate * 4);
  put(32, 0x100004);
  text(36, "data");
  put(40, bytes.length - 44);
  for (let c = 0; c < 2; c++) {
    const samples = audio.getChannelData(c);
    for (let i = 0; i < samples.length; i++)
      view.setInt16(
        44 + i * 4 + c * 2,
        Math.max(-1, Math.min(1, samples[i])) * 32767,
        true,
      );
  }
  return bytes;
}
