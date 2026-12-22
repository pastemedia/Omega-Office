import { createPortal } from "react-dom";
import React, { useState, useRef, useEffect } from "react";
import { Archive, Download, FolderOpen, X } from "lucide-react";
import { apps, download } from "./model";
import { makeBackup, readBackup, restoreCopies, Entry } from "./libraryBackup";
import "./backupDialog.css";

export function LibraryBackup({ docs, personal, commit, notice }) {
  const [open, show] = useState(false);
  return (
    <>
      <button onClick={() => show(true)}>
        <Archive />
        Backup &amp; restore
      </button>
      {open &&
        createPortal(
          <BackupDialog
            existing={[...docs, ...personal]}
            commit={commit}
            notice={notice}
            close={() => show(false)}
          />,
          document.body,
        )}
    </>
  );
}

function BackupDialog({ existing, commit, notice, close }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [incoming, preview] = useState<Entry[] | null>(null);
  const [selected, choose] = useState(
    new Set<number>(existing.map((_, i) => i)),
  );
  const [history, toggle] = useState(true);
  const [busy, working] = useState(false);
  const [error, warn] = useState("");
  const items = incoming ? incoming.map((e) => e.doc) : existing;
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  function reset(entries: Entry[] | null) {
    preview(entries);
    choose(new Set((entries ?? existing).map((_, i) => i)));
    warn("");
  }
  async function run(action: () => Promise<void>) {
    if (busy) return;
    working(true);
    warn("");
    try {
      await action();
    } catch (e) {
      warn(
        e.message ||
          "Could not complete the operation. Check available storage.",
      );
    } finally {
      working(false);
    }
  }
  async function transfer() {
    if (incoming) {
      const copies = await restoreCopies(
        incoming.filter((_, i) => selected.has(i)),
        existing,
        history,
      );
      commit(copies);
      close();
      notice("Restored " + copies.length + " independent copies.");
    } else {
      const blob = await makeBackup(
        existing.filter((_, i) => selected.has(i)),
        history,
      );
      const result = await download("Omega Library.omegabackup", blob);
      if (result !== false) {
        close();
        notice(
          window.office
            ? "Library backup saved."
            : "Library backup download started.",
        );
      }
    }
  }
  return (
    <dialog
      className="dialog backupDialog"
      aria-label="Library backup"
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <header>
        <Archive />
        <h2>{incoming ? "Restore copies" : "Library backup"}</h2>
        <button aria-label="Close backup" disabled={busy} onClick={close}>
          <X />
        </button>
      </header>
      <p>
        {incoming
          ? "Selected items will be added as new copies with “restored” in their names. Your current library stays intact."
          : "Save projects and personal templates to a file. Choose a separate drive for protection against device loss."}
      </p>
      <input
        ref={picker}
        aria-label="Open library backup"
        type="file"
        hidden
        accept=".omegabackup"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file)
            run(async () => {
              reset(null);
              reset(await readBackup(file));
            });
        }}
      />
      <fieldset disabled={busy}>
        <div className="backupActions">
          <button
            onClick={() => (incoming ? reset(null) : picker.current.click())}
          >
            <FolderOpen />
            {incoming ? "Back to backup" : "Open backup to restore"}
          </button>
          <button onClick={() => choose(new Set(items.map((_, i) => i)))}>
            Select all
          </button>
          <button onClick={() => choose(new Set())}>Clear</button>
        </div>
        <div className="backupItems">
          {items.map((d, i) => (
            <label key={i}>
              <input
                type="checkbox"
                aria-label={d.name || "Untitled"}
                checked={selected.has(i)}
                onChange={() => {
                  const next = new Set(selected);
                  if (next.has(i)) next.delete(i);
                  else next.add(i);
                  choose(next);
                }}
              />
              <span>
                {d.name || "Untitled"}
                <small>
                  {apps[d.type]}
                  {d.reusable ? " · Personal template" : ""}
                  {incoming
                    ? " · " + incoming[i].history.length + " saved versions"
                    : ""}
                </small>
              </span>
              <small>{new Date(d.time).toLocaleDateString()}</small>
            </label>
          ))}
          {!items.length && <p>No projects or templates yet.</p>}
        </div>
        <label>
          <input
            type="checkbox"
            checked={history}
            onChange={(e) => toggle(e.target.checked)}
          />{" "}
          Include versions and recovery checkpoints
        </label>
        <small>
          {incoming
            ? "Restore only trusted backups. A checksum detects damage but cannot identify the author."
            : "Unencrypted · Up to 128 MiB. Keep the original Office files separately. Device settings are excluded."}
        </small>
        {error && <p role="alert">{error}</p>}
        <footer>
          <span role="status">
            {busy
              ? "Working…"
              : selected.size + " of " + items.length + " selected"}
          </span>
          <button
            className="primary"
            disabled={!selected.size}
            onClick={() => run(transfer)}
          >
            <Download />
            {incoming ? "Restore selected copies" : "Save backup"}
          </button>
        </footer>
      </fieldset>
    </dialog>
  );
}
