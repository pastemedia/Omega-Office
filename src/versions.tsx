import { checkVersion } from "./localSaves";
import React, { useEffect, useState, useMemo } from "react";
import { Clock3, Copy, Trash2, X, Save } from "lucide-react";
import { library, versions, uid } from "./model";
import { parse } from "./review";
import { diffWordsWithSpace } from "diff";
function manuscriptText(d) {
  const root = parse(d.html);
  root
    .querySelectorAll("p,li,div,h1,h2,h3,h4,h5,h6,tr")
    .forEach((n) => n.after("\n"));
  return root.textContent.trim();
}
function summary(p) {
  const d = p.data;
  return [
    () => manuscriptText(d).length.toLocaleString() + " characters",
    () =>
      d.length +
      " sheets · " +
      d.reduce((n, s) => n + Object.keys(s.cells).length, 0).toLocaleString() +
      " cells",
    () => d.length + " slides",
    () =>
      d.scenes.length +
      " scenes · " +
      d.scenes.reduce((n, s) => n + s.duration, 0).toFixed(1) +
      " s",
  ][p.type]();
}
function changes(a, b, fields) {
  return Object.entries(fields)
    .filter(([, keys]: any) =>
      keys.some(
        (k) =>
          a?.[k] !== b?.[k] &&
          JSON.stringify(a?.[k]) !== JSON.stringify(b?.[k]),
      ),
    )
    .map(([label]) => label);
}
function compare(old, p) {
  const a = old.data,
    b = p.data;
  if (!p.type) {
    const before = manuscriptText(a),
      after = manuscriptText(b);
    const details = changes(a, b, {
      "page layout": ["book", "margin", "landscape", "size"],
      "headers or footers": ["header", "footer"],
      typography: ["font", "points", "spacing", "tracking"],
    });
    if (before === after && a.html !== b.html)
      details.push("formatting, structure or embedded content");
    const summary = details.length ? "Changed " + details.join(", ") + "." : "";
    if (before === after) return summary || "No changes in body text.";
    if (before.length + after.length > 200000)
      return "Text too long for inline comparison. Open a copy for review.";
    const diff = diffWordsWithSpace(before, after, {
      timeout: 250,
      maxEditLength: 4000,
    });
    return diff ? (
      <>
        {summary && <p>{summary}</p>}
        {diff.map(({ added, removed, value }, i) =>
          added ? (
            <ins key={i}>{value}</ins>
          ) : removed ? (
            <del key={i}>{value}</del>
          ) : (
            value
          ),
        )}
      </>
    ) : (
      "Too many changes to preview. Open a copy for review."
    );
  }
  if (p.type === 1) {
    const lines = [];
    for (const name of new Set([...a, ...b].map((s) => s.name))) {
      const l = a.find((s) => s.name === name),
        r = b.find((s) => s.name === name);
      if (!l || !r) {
        lines.push(name + (l ? " removed" : " added"));
        continue;
      }
      const sheetChanges = changes(l, r, {
        "column widths": ["widths"],
        rows: ["rowSettings"],
        "merged cells": ["merges"],
        rules: ["rules", "validations"],
        charts: ["chart", "charts"],
        pivot: ["pivot"],
        query: ["query"],
      });
      if (sheetChanges.length)
        lines.push(name + " · " + sheetChanges.join(", ") + " changed");
      for (const key of new Set([
        ...Object.keys(l.cells),
        ...Object.keys(r.cells),
        ...["formats", "styles", "extras"].flatMap((k) => [
          ...Object.keys(l[k] || {}),
          ...Object.keys(r[k] || {}),
        ]),
      ])) {
        if (l.cells[key] !== r.cells[key])
          lines.push(
            name +
              " · " +
              key +
              "   " +
              String(l.cells[key] ?? "∅") +
              " → " +
              String(r.cells[key] ?? "∅"),
          );
        const details = [];
        if (l.formats?.[key] !== r.formats?.[key])
          details.push("number format");
        if (JSON.stringify(l.styles?.[key]) !== JSON.stringify(r.styles?.[key]))
          details.push("style");
        if (l.extras?.[key]?.note !== r.extras?.[key]?.note)
          details.push("note");
        if (details.length)
          lines.push(
            name + " · " + key + "   " + details.join(", ") + " changed",
          );
        if (lines.length >= 100)
          return lines.join("\n") + "\nShowing the first 100 differences.";
      }
    }
    return (
      lines.join("\n") ||
      "No differences detected in compared cells or sheet settings."
    );
  }
  const movie = p.type === 3,
    left = movie ? a.scenes : a,
    right = movie ? b.scenes : b;
  const lines = [];
  if (movie) {
    const global = changes(a, b, {
      "aspect ratio": ["ratio"],
      music: ["music", "volume"],
    });
    if (global.length) lines.push("Movie · " + global.join(", ") + " changed");
  }
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const l = left[i],
      r = right[i],
      label = (movie ? "Scene " : "Slide ") + (i + 1);
    if (!l || !r) {
      lines.push(label + (!l ? " added" : " removed"));
      continue;
    }
    const detail = changes(
      l,
      r,
      movie
        ? {
            media: ["src", "video"],
            motion: ["frames", "keys", "motion", "smooth", "endEase"],
            transition: ["transition", "transitionEase", "blend"],
            caption: ["caption"],
            duration: ["duration"],
          }
        : {
            background: ["bg"],
            "speaker notes": ["notes"],
            transition: ["transition", "speed"],
            objects: ["items"],
          },
    );
    if (detail.length)
      lines.push(label + " · " + detail.join(", ") + " changed");
    else if (JSON.stringify(l) !== JSON.stringify(r))
      lines.push(label + " changed");
  }
  return lines.join("\n") || "No changes in " + (movie ? "scenes." : "slides.");
}
export function Versions({ p, open, close, notice, Preview }) {
  const [items, set] = useState([]),
    [title, type] = useState(""),
    [selected, select] = useState(null),
    [doc, show] = useState(null),
    [unreadable, markUnreadable] = useState(false),
    [busy, wait] = useState(false);
  async function refresh() {
    const list = await versions(p.id);
    const old = await library("recover", p.id);
    if (old)
      list.push({ key: null, title: "Recovery checkpoint", time: old.time });
    list.sort((a, b) => b.time - a.time);
    set(list);
    select(list[0] || null);
  }
  useEffect(() => {
    refresh().catch((e) => notice(e.message));
  }, []);
  useEffect(() => {
    let active = true;
    show(null);
    markUnreadable(false);
    if (selected)
      (selected.key
        ? versions(p.id, "get", selected.key)
        : library("recover", p.id)
      )
        .then((d) => {
          if (active) show(checkVersion(d, p));
        })
        .catch(() => {
          if (active) markUnreadable(true);
        });
    return () => {
      active = false;
    };
  }, [selected]);
  const difference = useMemo(() => (doc ? compare(doc, p) : null), [doc, p]);
  async function change(remove = false) {
    if (
      remove &&
      !confirm(
        "Delete this saved version? The current project will stay unchanged.",
      )
    )
      return;
    wait(true);
    try {
      if (remove) await versions(p.id, "delete", selected.key);
      else {
        await versions(p.id, "add", undefined, {
          title: title.trim(),
          project: p,
        });
        type("");
      }
      await refresh();
    } catch (e) {
      notice("Could not update local versions. " + e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <div
      className="shade historyShade"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        className="dialog historyDialog"
        role="dialog"
        aria-modal="true"
        aria-label="Version history"
      >
        <header>
          <Clock3 />
          <h2>Version history</h2>
          <div className="grow" />
          <button title="Close history" onClick={close}>
            <X />
          </button>
        </header>
        <div className="versionsBody">
          <aside>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (title.trim()) change();
              }}
            >
              <input
                autoFocus
                maxLength={72}
                aria-label="Version name"
                placeholder="Name this version"
                value={title}
                onChange={(e) => type(e.target.value)}
              />
              <button className="primary" disabled={!title.trim() || busy}>
                <Save />
                Save version
              </button>
            </form>
            <small>On this device · separate from exports</small>
            {items.map((item) => (
              <button
                key={String(item.key)}
                disabled={busy}
                className={selected === item ? "chosen" : ""}
                onClick={() => select(item)}
              >
                <b>{item.title}</b>
                <small>{new Date(item.time).toLocaleString()}</small>
              </button>
            ))}
          </aside>
          <section>
            {doc ? (
              <>
                <div className="historyTop">
                  <Preview p={doc} />
                  <div>
                    <h3>{doc.name}</h3>
                    <small>{summary(doc)}</small>
                  </div>
                </div>
                <b>Changes since this version</b>
                <div className="versionDiff">{difference}</div>
                <footer>
                  {selected?.key && (
                    <button
                      title="Delete version"
                      disabled={busy}
                      onClick={() => change(true)}
                    >
                      <Trash2 />
                    </button>
                  )}
                  <div className="grow" />
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() => {
                      close();
                      open({
                        ...doc,
                        id: uid(),
                        name: doc.name + " — " + selected.title,
                        time: Date.now(),
                      });
                    }}
                  >
                    <Copy />
                    Open as copy
                  </button>
                </footer>
              </>
            ) : (
              <p>
                {unreadable
                  ? "This version could not be read. Choose another version or use Recover to try an earlier checkpoint."
                  : items.length
                    ? "Loading version…"
                    : "Save a version before making changes. You can open it as a separate copy later."}
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
