import { useEffect, useRef, useState } from "react";
import { library, versions } from "./model";
import { validate } from "./validate";

type Pending = { failed: boolean };
export function useLocalSaves(notice) {
  // The close guard must see new edits even before React paints.
  const pending = useRef(new Map<string, Pending>());
  const [, render] = useState(0);
  function changed() {
    render((n) => n + 1);
  }
  useEffect(() => {
    function guard(event: BeforeUnloadEvent) {
      if (!pending.current.size) return;
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, []);
  function save(project) {
    const id = project.id,
      attempt = { failed: false };
    pending.current.set(id, attempt);
    changed();
    return library("put", project).then(
      () => {
        if (pending.current.get(id) !== attempt) return;
        pending.current.delete(id);
        changed();
        return true;
      },
      () => {
        if (pending.current.get(id) !== attempt) return;
        attempt.failed = true;
        changed();
        if (project.reusable) return false;
        notice(
          "Could not save " +
            (project.name || "Untitled") +
            ". Retry or export an Omega project before closing.",
        );
      },
    );
  }
  function forget(id: string) {
    pending.current.delete(id);
    changed();
  }
  return { save, forget, pending: pending.current };
}

export function checkVersion(doc, project) {
  if (
    !doc ||
    doc.id !== project.id ||
    doc.type !== project.type ||
    typeof doc.name !== "string"
  )
    throw Error("Unreadable saved version");
  validate(doc);
  return doc;
}

// Read one snapshot at a time. A named version is never silently chosen
// instead of an automatic checkpoint.
export async function checkpoint(project) {
  let damaged = false;
  try {
    const current = await library("recover", project.id);
    if (current) return { doc: checkVersion(current, project), earlier: false };
  } catch {
    damaged = true;
  }
  for (const entry of await versions(project.id)) {
    if (entry.key[3] !== "auto") continue;
    try {
      const doc = checkVersion(
        await versions(project.id, "get", entry.key),
        project,
      );
      return { doc, earlier: true };
    } catch {
      damaged = true;
    }
  }
  if (damaged)
    throw Error(
      "No readable recovery checkpoint. Check named copies in Versions.",
    );
  return null;
}
