import React, { useEffect, useRef, useState } from "react";
import { project, apps } from "./model";
export function TemplateDialog({ p, close, items, commit }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, set] = useState(p.name.slice(0, 80));
  const [busy, working] = useState(false);
  const [error, warn] = useState("");
  useEffect(() => {
    dialog.current.showModal();
    dialog.current.querySelector("input").select();
  }, []);
  const duplicate = items.some(
    (t) =>
      t.type === p.type && t.name.toLowerCase() === name.trim().toLowerCase(),
  );
  return (
    <dialog
      ref={dialog}
      className="dialog templateDialog"
      aria-label="Save as template"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim() || duplicate || busy) return;
          working(true);
          try {
            const item = {
              ...project(p.type, name.trim(), structuredClone(p.data)),
              reusable: true,
            };
            await commit(item);
            close();
          } catch {
            warn(
              "Could not save this template. Check available storage and try again.",
            );
            working(false);
          }
        }}
      >
        <h2>Save as template</h2>
        <p>
          Keep a reusable copy of this {apps[p.type]} project on this device.
          All current content is included.
        </p>
        <label>
          Template name
          <input
            required
            autoFocus
            value={name}
            maxLength={80}
            disabled={busy}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        {duplicate && (
          <p role="alert">
            Choose another name for this {apps[p.type]} template.
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="row">
          <div className="grow" />
          <button type="button" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button
            className="primary"
            disabled={busy || !name.trim() || duplicate}
          >
            {busy ? "Saving…" : "Save template"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
