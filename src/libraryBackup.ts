import { library, versions, restoreLibrary, uid } from "./model";
import { validate } from "./validate";

const maxBytes = 128 * 1024 * 1024;
const prefix = "Omega Office library 1\n";
const tooLarge =
  "Backups can hold up to 128 MiB. Select fewer projects or omit history.";
const damaged =
  "This backup is damaged or unsupported. No projects were added.";
type Revision = {
  kind: "latest" | "auto" | "named";
  time: number;
  title: string;
  doc: any;
};
export type Entry = { doc: any; history: Revision[] };

async function checksum(bytes: ArrayBuffer) {
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
function check(entry: Entry, checked = false) {
  const doc = entry?.doc;
  if (
    !doc ||
    typeof doc.id !== "string" ||
    typeof doc.name !== "string" ||
    !Number.isFinite(doc.time) ||
    !Array.isArray(entry.history)
  )
    throw Error(damaged);
  if (!checked) validate(doc);
  let latest = false;
  for (const revision of entry.history) {
    if (
      !revision ||
      !["latest", "auto", "named"].includes(revision.kind) ||
      !Number.isFinite(revision.time) ||
      typeof revision.title !== "string" ||
      revision.doc?.id !== doc.id ||
      revision.doc.type !== doc.type ||
      !Number.isFinite(revision.doc.time) ||
      typeof revision.doc.name !== "string"
    )
      throw Error(damaged);
    if (revision.kind === "latest") {
      if (latest) throw Error(damaged);
      latest = true;
    }
    validate(revision.doc);
  }
}

export async function makeBackup(docs: any[], includeHistory: boolean) {
  const parts: Blob[] = [];
  let size = 0;
  for (const doc of docs) {
    // Serialize one revision at a time so a long video history can hit
    // the file limit without loading every earlier movie into memory.
    let count = 0;
    function append(text: string) {
      const part = new Blob([text]);
      size += part.size;
      if (size + prefix.length + 65 > maxBytes) throw Error(tooLarge);
      parts.push(part);
    }
    const verify = (record, revision?: Revision) => {
      try {
        check({ doc: record, history: revision ? [revision] : [] }, !!revision);
      } catch {
        throw Error(
          "Could not verify “" +
            doc.name +
            "”. Try omitting history or deselect this item.",
        );
      }
    };
    const text = JSON.stringify(doc);
    const record = JSON.parse(text);
    verify(record);
    append('{"doc":' + text + ',"history":[');
    function add(revision: Revision) {
      const raw = JSON.stringify(revision);
      verify(record, JSON.parse(raw));
      append((count++ ? "," : "") + raw);
    }
    if (includeHistory) {
      const latest = await library("recover", doc.id);
      if (latest)
        add({ kind: "latest", time: latest.time, title: "", doc: latest });
      for (const { key, time, title } of await versions(doc.id)) {
        const prior = await versions(doc.id, "get", key);
        add({
          kind: key[3] === "auto" ? "auto" : "named",
          time,
          title,
          doc: prior,
        });
      }
    }
    append("]}\n");
  }
  if (!parts.length) throw Error("Select a project or template.");
  const payload = new Blob(parts);
  return new Blob(
    [prefix, await checksum(await payload.arrayBuffer()), "\n", payload],
    { type: "application/octet-stream" },
  );
}

export async function readBackup(file: File): Promise<Entry[]> {
  if (file.size > maxBytes) throw Error(tooLarge);
  const offset = prefix.length + 65;
  const header = await file.slice(0, offset).text();
  const bytes = await file.slice(offset).arrayBuffer();
  if (header !== prefix + (await checksum(bytes)) + "\n") throw Error(damaged);
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (!text.endsWith("\n")) throw Error(damaged);
    return text
      .slice(0, -1)
      .split("\n")
      .map((line) => {
        const entry = JSON.parse(line);
        check(entry);
        return entry;
      });
  } catch {
    throw Error(damaged);
  }
}

export async function restoreCopies(
  entries: Entry[],
  existing: any[],
  includeHistory: boolean,
) {
  const names = new Set(existing.map((d) => d.name.toLowerCase()));
  const history: any[] = [];
  const copies = entries.map(({ doc, history: revisions }) => {
    const id = uid();
    const base = (doc.name.trim() || "Untitled") + " restored";
    let name = base,
      n = 2;
    while (names.has(name.toLowerCase())) name = base + " " + n++;
    names.add(name.toLowerCase());
    const copy = (d) => ({
      id,
      type: d.type,
      name: d.name,
      data: d.data,
      time: d.time,
      star: d.star === true,
      reusable: doc.reusable === true,
    });
    if (includeHistory)
      for (const rev of revisions) {
        const project = copy(rev.doc);
        history.push(
          rev.kind === "latest"
            ? project
            : {
                id: [
                  id,
                  rev.time,
                  rev.kind === "auto" ? "Earlier checkpoint" : rev.title,
                  rev.kind === "auto" ? "auto" : uid(),
                ],
                project,
              },
        );
      }
    return { ...copy(doc), name };
  });
  if (!copies.length) throw Error("Select a project or template.");
  await restoreLibrary(copies, history);
  return copies;
}
