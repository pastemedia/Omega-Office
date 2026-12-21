// Short original PCM cues, generated locally. Only embedded WAVs are played.
export const soundNames = ["Chime", "Bell", "Pop"];
export const wavPrefix = "data:audio/wav;base64,";
export const wavLimit = 1048576;
const preset = new Map<string, string>();
function wav(name: string) {
  const rate = 22050;
  const length = Math.floor(rate * { Chime: 0.85, Bell: 1.1, Pop: 0.22 }[name]);
  const bytes = new Uint8Array(44 + 2 * length),
    view = new DataView(bytes.buffer);
  function word(pos: number, n: number) {
    view.setUint16(pos, n, true);
  }
  function long(pos: number, n: number) {
    view.setUint32(pos, n, true);
  }
  bytes.set(new TextEncoder().encode("RIFF    WAVEfmt ".padEnd(36) + "data"));
  long(4, bytes.length - 8);
  long(16, 16);
  word(20, 1);
  word(22, 1);
  long(24, rate);
  long(28, rate * 2);
  word(32, 2);
  word(34, 16);
  long(40, length * 2);
  for (let i = 0; i < length; i++) {
    const t = i / rate;
    const tone = (hz, at = 0, decay = 6) => {
      const x = t - at;
      return x < 0
        ? 0
        : Math.sin(2 * Math.PI * hz * x) *
            Math.min(1, 150 * x) *
            Math.exp(-x * decay);
    };
    const sample =
      name === "Chime"
        ? tone(660) + tone(990, 0.16)
        : name === "Bell"
          ? tone(880, 0, 4) + 0.32 * tone(1765)
          : tone(350 + 900 * t, 0, 20);
    word(
      44 + i * 2,
      Math.round(sample * 11500 * Math.min(1, (length - i) / 200)),
    );
  }
  return encodeWave(bytes);
}
export function encodeWave(bytes: Uint8Array) {
  if (bytes.length < 44 || bytes.length > wavLimit) return;
  let raw = "";
  for (let i = 0; i < bytes.length; i += 8192)
    raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
  if (!raw.startsWith("RIFF") || raw.slice(8, 12) !== "WAVE") return;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pcm = false;
  for (let i = 12; i + 8 <= bytes.length;) {
    const n = view.getUint32(i + 4, true);
    if (n > bytes.length - i - 8) return;
    const tag = raw.slice(i, i + 4);
    if (tag === "fmt " && n >= 16)
      pcm =
        view.getUint16(i + 8, true) === 1 &&
        [1, 2].includes(view.getUint16(i + 10, true)) &&
        [8, 16, 24, 32].includes(view.getUint16(i + 22, true));
    if (tag === "data" && n && pcm) return wavPrefix + btoa(raw);
    i += 8 + n + (n % 2);
  }
}
export function soundData(value) {
  if (soundNames.includes(value)) {
    if (!preset.has(value)) preset.set(value, wav(value));
    return preset.get(value);
  }
  if (
    typeof value === "string" &&
    value.startsWith(wavPrefix) &&
    value.length < 1400000
  ) {
    try {
      return encodeWave(
        Uint8Array.from(atob(value.slice(wavPrefix.length)), (s) =>
          s.charCodeAt(0),
        ),
      );
    } catch {
      return;
    }
  }
}
const rel =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
export async function readSound(
  transition: Element,
  links,
  zip,
  cache: Map<string, string>,
) {
  const child = (e: Element, name: string) =>
    Array.from(e?.children ?? []).find((v) => v.localName === name);
  const action = child(transition, "sndAc");
  if (child(action, "endSnd")) return { transitionSound: "Stop" };
  const start = child(action, "stSnd"),
    id = child(start, "snd")?.getAttributeNS(rel, "embed");
  const target = id && links[id];
  if (
    typeof target !== "string" ||
    !/^(?:\.\.\/|\/ppt\/)media\/[^/\\]+\.wav$/i.test(target)
  )
    return;
  const path = "ppt/media/" + target.split("/").pop();
  if (!cache.has(path)) {
    const part = zip.file(path);
    if (!part || part._data?.uncompressedSize > wavLimit) return;
    const data = encodeWave(await part.async("uint8array"));
    if (!data) return;
    cache.set(
      path,
      soundNames.find((name) => soundData(name) === data) ?? data,
    );
  }
  return {
    transitionSound: cache.get(path),
    soundLoop: ["true", "1"].includes(start.getAttribute("loop")),
  };
}
export async function addSound(
  zip,
  index: number,
  slide,
  cache: Map<string, string>,
) {
  if (slide.transitionSound === "Stop") return "<p:sndAc><p:endSnd/></p:sndAc>";
  const data = soundData(slide.transitionSound);
  if (!data) return "";
  if (!cache.has(data)) {
    const file = "omega-transition-" + (cache.size + 1) + ".wav";
    cache.set(data, file);
    zip.file("ppt/media/" + file, data.slice(wavPrefix.length), {
      base64: true,
    });
    const types = "[Content_Types].xml";
    const xml = await zip.file(types).async("string");
    zip.file(
      types,
      xml.replace(
        "</Types>",
        '<Override PartName="/ppt/media/' +
          file +
          '" ContentType="audio/wav"/></Types>',
      ),
    );
  }
  const file = cache.get(data),
    path = "ppt/slides/_rels/slide" + index + ".xml.rels";
  const xml = await zip.file(path).async("string");
  const id = "rIdOmegaTransition";
  if (xml.includes(id)) throw Error("Transition relationship already exists");
  zip.file(
    path,
    xml.replace(
      "</Relationships>",
      '<Relationship Id="' +
        id +
        '" Type="' +
        rel +
        '/audio" Target="../media/' +
        file +
        '"/></Relationships>',
    ),
  );
  return (
    '<p:sndAc><p:stSnd loop="' +
    (slide.soundLoop ? "1" : "0") +
    '"><p:snd r:embed="' +
    id +
    '" name="' +
    file +
    '"/></p:stSnd></p:sndAc>'
  );
}
