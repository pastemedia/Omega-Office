import JSZip from "jszip";

// MS-OVBA compressed containers have independent 4 KiB history windows.
export function decompress(input: Uint8Array, limit: number) {
  const out: number[] = [];
  const invalid = () => {
    throw Error("Invalid or oversized VBA stream");
  };
  if (input[0] !== 1) invalid();
  for (let p = 1; p < input.length;) {
    const header = input[p] | (input[p + 1] << 8),
      end = p + (header & 4095) + 3,
      start = out.length;
    if ((header & 0x7000) !== 0x3000 || end > input.length) invalid();
    p += 2;
    if (!(header & 0x8000)) {
      if (end - p !== 4096) invalid();
      out.push(...input.subarray(p, end));
      p = end;
    }
    while (p < end) {
      const flags = input[p++];
      for (let bit = 0; bit < 8 && p < end; bit++) {
        if (flags & (1 << bit)) {
          if (p + 2 > end) invalid();
          const token = input[p++] | (input[p++] << 8);
          const used = out.length - start;
          const bits = Math.max(4, Math.ceil(Math.log2(used)));
          const distance = (token >>> (16 - bits)) + 1;
          const length = (token & (65535 >>> bits)) + 3;
          if (distance > used || used + length > 4096) invalid();
          for (let i = 0; i < length; i++) out.push(out[out.length - distance]);
        } else out.push(input[p++]);
        if (out.length - start > 4096) invalid();
      }
    }
    if (out.length > limit) invalid();
  }
  return Uint8Array.from(out);
}
function clean(source: string) {
  const text = source.replace(/^Attribute\s+[^\r\n]+/gim, "").trim();
  if (!text || text.length > 16000 || text.includes("\0"))
    throw Error("Choose a text module of up to 16,000 characters.");
  return text;
}
export async function modules(file: File) {
  if (file.size > 64000000) throw Error("Choose a file under 64 MB.");
  if (/\.bas$/i.test(file.name)) {
    if (file.size > 64000) throw Error("Module too large");
    const data = await file.arrayBuffer();
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(data);
    } catch {
      text = new TextDecoder("windows-1252").decode(data);
    }
    return [{ name: file.name, text: clean(text) }];
  }
  if (!/\.xlsm$/i.test(file.name))
    throw Error("Choose an XLSM workbook or BAS module.");
  const zip = await JSZip.loadAsync(file);
  const bin = zip.file("xl/vbaProject.bin");
  if (!bin || (bin as any)._data.uncompressedSize > 8000000)
    throw Error("No supported VBA project found.");
  const CFB = await import("cfb");
  const project = CFB.read(await bin.async("uint8array"), { type: "array" });
  function stream(path: string) {
    const i = project.FullPaths.findIndex((p) =>
      p.toLowerCase().endsWith("/" + path.toLowerCase()),
    );
    if (i < 0) throw Error("Missing VBA stream " + path);
    return Uint8Array.from(project.FileIndex[i].content as Uint8Array);
  }
  const dir = decompress(stream("VBA/dir"), 1000000);
  const view = new DataView(dir.buffer);
  // ProjectCodePage and ProjectModules are followed by length-prefixed records.
  function find(id: number, size: number, start = 0) {
    for (let i = start; i + 6 + size <= dir.length; i++)
      if (
        view.getUint16(i, true) === id &&
        view.getUint32(i + 2, true) === size
      )
        return i + 6;
    throw Error("Unsupported VBA directory");
  }
  const cp = view.getUint16(find(3, 2), true);
  const decode = new TextDecoder(cp === 65001 ? "utf-8" : "windows-" + cp);
  const info = decode.decode(stream("PROJECT"));
  const standard = new Set(
    Array.from(info.matchAll(/^Module=([^\r\n]+)/gm), (m) =>
      m[1].trim().toLowerCase(),
    ),
  );
  let p = find(15, 2),
    count = view.getUint16(p, true);
  if (count > 128) throw Error("Too many VBA modules");
  p += 2;
  const result: { name: string; text: string }[] = [];
  for (let i = 0; i < count; i++) {
    let name = "",
      path = "",
      offset = -1;
    for (;;) {
      if (p + 6 > dir.length) throw Error("Incomplete VBA directory");
      const id = view.getUint16(p, true),
        len = view.getUint32(p + 2, true);
      p += 6;
      if (p + len > dir.length) throw Error("Invalid VBA record size");
      if (id === 25) name = decode.decode(dir.subarray(p, p + len));
      if (id === 26) path = decode.decode(dir.subarray(p, p + len));
      if (id === 49 && len === 4) offset = view.getUint32(p, true);
      p += len;
      if (id === 43) break;
    }
    if (!standard.has(name.toLowerCase()) || !path || offset < 0) continue;
    const source = decompress(stream("VBA/" + path).subarray(offset), 64000);
    const text = decode.decode(source);
    if (/^\s*(?:(?:Public|Private)\s+)?Sub\s+/im.test(text))
      result.push({ name, text: clean(text) });
  }
  if (!result.length) throw Error("No standard module with a Sub was found.");
  return result;
}
