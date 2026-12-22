import React, { useState } from "react";
import { createEngine, formulaNames } from "./engine";
import { localFormula, validName } from "./localFormula";
import {
  workbookFunctions,
  validFunctions,
  functionLookup,
} from "./workbookFunctions";
import { protectedBook, protectedSheet } from "./sheetProtection";

export function FunctionManager({ data, update, idx }) {
  const [local, setLocal] = useState(false);
  const list = local
    ? (data[idx].localFunctions ?? [])
    : workbookFunctions(data);
  const [editing, select] = useState("");
  const [name, rename] = useState("");
  const [text, write] = useState("");
  const [error, warn] = useState("");
  const [confirm, ask] = useState(false);
  const owner = local
    ? data[idx]
    : (data.find((s) => s.functions?.length) ?? data[0]);
  const locked = protectedBook(data) || protectedSheet(owner);
  function load(item?) {
    select(item?.name ?? "");
    rename(item?.name ?? "");
    write(item?.formula ?? "");
    warn("");
    ask(false);
  }
  function commit(functions) {
    update(
      data.map((s) =>
        s === owner
          ? { ...owner, [local ? "localFunctions" : "functions"]: functions }
          : s,
      ),
    );
    load();
  }
  function save() {
    const key = name.trim().toUpperCase();
    const formula =
      "=" +
      text
        .trim()
        .replace(/^=\s*/, "")
        .replace(/^lambda\s*\(/i, "LAMBDA(");
    if (
      !validName(key) ||
      formulaNames.includes(key) ||
      /^(_XLFN\.|_XLPM\.|HF\.|_XLNM\.)/.test(key) ||
      data.some((s) =>
        [
          ...Object.keys(s.names ?? {}),
          ...(s.tables ?? []).map((t) => t.name),
        ].some((n) => n?.toUpperCase() === key),
      ) ||
      list.some((f) => f.name !== editing && f.name.toUpperCase() === key)
    )
      return warn(
        "Use a unique function name such as LineTotal. Avoid cell addresses, ranges and built-in functions.",
      );
    const item = { name: name.trim(), formula };
    const next = editing
      ? list.map((f) => (f.name === editing ? item : f))
      : [...list, item];
    if (
      !editing &&
      data.reduce(
        (sum, s) =>
          sum + (s.functions?.length ?? 0) + (s.localFunctions?.length ?? 0),
        0,
      ) >= 4096
    )
      return warn("This workbook has reached the limit of 4,096 functions.");
    if (!validFunctions(next))
      return warn(
        "Use =LAMBDA(parameters, calculation) with up to 8,192 characters and 256 functions per scope.",
      );
    try {
      localFormula(
        formula,
        "write",
        functionLookup(data, local ? idx : -1),
        true,
      );
      const parser = createEngine(data);
      try {
        if (!parser.validateFormula(formula)) throw Error("Invalid formula");
      } finally {
        parser.destroy();
      }
    } catch {
      return warn(
        "Check the LAMBDA parameters, parentheses and final calculation.",
      );
    }
    commit(next);
  }
  return (
    <section className="functionManager">
      <h3>Workbook functions</h3>
      <label>
        Scope
        <select
          aria-label="Function scope"
          value={local ? "sheet" : "workbook"}
          onChange={(e) => {
            load();
            setLocal(e.target.value === "sheet");
          }}
        >
          <option value="workbook">Workbook</option>
          <option value="sheet">Worksheet · {data[idx].name}</option>
        </select>
      </label>
      {local && (
        <small>
          A worksheet function takes precedence here when the workbook uses the
          same name.
        </small>
      )}
      {list.length > 0 && (
        <label>
          Manage function
          <select
            aria-label="Manage function"
            value={editing}
            onChange={(e) => load(list.find((f) => f.name === e.target.value))}
          >
            <option value="">New function</option>
            {list.map((f) => (
              <option key={f.name}>{f.name}</option>
            ))}
          </select>
        </label>
      )}
      <label>
        Function name
        <input
          aria-label="Function name"
          value={name}
          placeholder="LineTotal"
          disabled={!!editing || locked}
          onChange={(e) => rename(e.target.value)}
        />
      </label>
      <label>
        Definition
        <textarea
          aria-label="Function definition"
          rows={4}
          disabled={locked}
          value={text}
          placeholder="=LAMBDA(qty,rate,qty*rate)"
          onChange={(e) => {
            write(e.target.value);
            ask(false);
          }}
        />
      </label>
      <small>
        {local
          ? "Call from another sheet with ='" +
            owner.name.replaceAll("'", "''") +
            "'!"
          : "Call on any sheet with ="}
        {name.trim() || "LineTotal"}(A1,B1) for two arguments.
      </small>
      {error && <p role="alert">{error}</p>}
      {locked ? (
        <small>
          Unprotect the workbook and {owner.name} to edit functions.
        </small>
      ) : confirm ? (
        <>
          <p>Deleting {name} may change or break formulas that call it.</p>
          <div className="row">
            <button onClick={() => ask(false)}>Cancel</button>
            <button
              onClick={() => commit(list.filter((f) => f.name !== editing))}
            >
              Confirm deletion
            </button>
          </div>
        </>
      ) : (
        <div className="row">
          <button className="primary" onClick={save}>
            {editing ? "Update function" : "Add function"}
          </button>
          {editing && (
            <button onClick={() => ask(true)}>Delete function</button>
          )}
        </div>
      )}
    </section>
  );
}
