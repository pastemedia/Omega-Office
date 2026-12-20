import React, { useState } from "react";
import { modules } from "./vbaSource";
import { expression } from "./expressions";
import { rectangle } from "./ranges";
import { editing, each, setChecked } from "./workbookTools";
import { column, rowNum, letter } from "./coordinates";
const example = `Sub Totals()
  Dim i As Long
  For i = 2 To 6
    Cells(i, 4).Value = Cells(i, 2).Value - Cells(i, 3).Value
  Next i
  Range("D1").Value = "Remaining"
  Range("D1").Font.Bold = True
  Range("D7").Formula = "=SUM(D2:D6)"
End Sub`;
export function executeMacro(source, s, values) {
  if (s.pivot || s.query || s.modelReport)
    throw Error("Run macros on source sheets only");
  if (!source.trim() || source.length > 16000)
    throw Error("Enter up to 16,000 characters");
  let vars = new Map<string, any>();
  const cells = { ...s.cells },
    styles = { ...s.styles },
    formats = { ...s.formats },
    writes = new Set<string>();
  let budget = 25000;
  let lines = source
    .split(/\r?\n/)
    .map((t) => t.replace(/'(?=(?:[^"]*"[^"]*")*[^"]*$).*$/, "").trim())
    .filter((t) => t && !t.startsWith("'"));
  if (/^option explicit$/i.test(lines[0])) lines.shift();
  function assign(name: string, value: any) {
    const slot = vars.get(name);
    if (slot) slot.value = value;
    else vars.set(name, { value });
  }
  const procedures = new Map<
    string,
    { kind: string; params: { name: string; byRef: boolean }[]; body: string[] }
  >();
  let entry = "";
  if (/^(?:(?:private|public)\s+)?(?:sub|function)\s/i.test(lines[0])) {
    for (let i = 0; i < lines.length; i++) {
      const head = lines[i].match(
        /^(?:(?:private|public)\s+)?(sub|function)\s+(\w+)\s*\(([^()]*)\)(?:\s+As\s+(?:String|Double|Long|Integer|Variant|Boolean))?$/i,
      );
      if (!head) throw Error("Expected Sub or Function declaration");
      const kind = head[1].toLowerCase(),
        name = head[2].toLowerCase();
      const params = head[3].trim()
        ? head[3].split(",").map((p) => {
            const m = p
              .trim()
              .match(
                /^(?:(ByVal|ByRef)\s+)?(\w+)(?:\s+As\s+(?:String|Double|Long|Integer|Variant|Boolean))?$/i,
              );
            if (!m) throw Error("Expected a named parameter");
            return {
              name: m[2].toLowerCase(),
              byRef: m[1]?.toLowerCase() !== "byval",
            };
          })
        : [];
      if (
        procedures.has(name) ||
        new Set(params.map((p) => p.name)).size !== params.length
      )
        throw Error("Duplicate procedure or parameter");
      const start = ++i;
      while (i < lines.length && !/^end\s+(?:sub|function)$/i.test(lines[i]))
        i++;
      if (lines[i]?.toLowerCase().replace(/\s+/g, " ") !== "end " + kind)
        throw Error("Missing End " + kind);
      procedures.set(name, { kind, params, body: lines.slice(start, i) });
      if (kind === "sub" && !params.length && (!entry || name === "main"))
        entry = name;
    }
    if (!entry) throw Error("Include a parameterless Sub");
  }
  let calls = 0;
  function invoke(id: string, args: any[], kind: string, names: string[] = []) {
    spend();
    const proc = procedures.get(id);
    if (!proc || proc.kind !== kind || proc.params.length !== args.length)
      throw Error("Check " + kind + " " + id + " and its arguments");
    if (++calls > 16) throw Error("Procedure call depth exceeded");
    const oldLines = lines,
      oldVars = vars;
    try {
      lines = proc.body;
      vars = new Map(
        proc.params.map((p, i) => [
          p.name,
          p.byRef && oldVars.has(names[i])
            ? oldVars.get(names[i])
            : { value: args[i] },
        ]),
      );
      const signal = run(0, lines.length, 0);
      if (signal && signal !== kind) throw Error("Exit outside matching block");
      if (kind === "function" && !vars.has(id))
        throw Error("Function did not return a value");
      return vars.get(id)?.value;
    } finally {
      lines = oldLines;
      vars = oldVars;
      calls--;
    }
  }
  const spend = () => {
    if (--budget < 0) throw Error("Macro limit reached");
  };
  function value(raw) {
    return expression(
      raw.replace(
        /\b((?:Range|Cells)\([^()]*\))\.Value2?\b(?=(?:[^"]*"[^"]*")*[^"]*$)/gi,
        "$1",
      ),
      (name, args, names) => {
        const id = name.toLowerCase();
        if (args && procedures.has(id))
          return invoke(id, args, "function", names);
        if (!args) {
          if (vars.has(id)) return vars.get(id)?.value;
          if (["true", "false"].includes(id)) return id === "true";
        }
        if (args && ["range", "cells"].includes(id)) {
          const r = target(id, args);
          if (r.size !== 1) throw Error("Read one cell at a time");
          if (writes.has(r.a)) {
            if (String(cells[r.a]).startsWith("="))
              throw Error("Read new formulas after applying changes");
            return cells[r.a] ?? 0;
          }
          return values[r.y]?.[r.x] ?? 0;
        }
        if (args?.length === 1) {
          if (id === "ucase") return String(args[0]).toUpperCase();
          if (id === "lcase") return String(args[0]).toLowerCase();
          if (id === "trim") return String(args[0]).trim();
          if (id === "len") return String(args[0]).length;
          if (id === "abs") return Math.abs(+args[0]);
        }
        throw Error("Unsupported VBA name " + name);
      },
    );
  }
  function target(id, args) {
    if (
      id === "cells" &&
      (!Number.isInteger(args[1]) ||
        args[1] < 1 ||
        args[1] > 16384 ||
        !Number.isInteger(args[0]))
    )
      throw Error("Use numeric row and column indices");
    const r = rectangle(
      id === "range" ? String(args[0]) : letter(args[1] - 1) + args[0],
    );
    if (!r || args.length !== (id === "range" ? 1 : 2))
      throw Error("Invalid range");
    return r;
  }
  function condition(code) {
    const test = value(code);
    if (!["boolean", "number"].includes(typeof test))
      throw Error("Use a comparison or numeric condition");
    return Boolean(test);
  }
  function run(start, end, depth): string | undefined {
    if (depth > 8) throw Error("Too many loops");
    for (let i = start; i < end; i++) {
      spend();
      const line = lines[i];
      if (line.length > 2048) throw Error("Statement too long");
      const select = line.match(/^Select\s+Case\s+(.+)$/i);
      if (select) {
        const subject = value(select[1]);
        const arms: { when: string; at: number }[] = [];
        let j = i + 1,
          level = 1;
        for (; j < end; j++) {
          spend();
          if (/^Select\s+Case\s+/i.test(lines[j])) level++;
          if (/^End\s+Select$/i.test(lines[j]) && !--level) break;
          const arm = lines[j].match(/^Case\s+(.+)$/i);
          if (level === 1 && arm) {
            if (/^else$/i.test(arms.at(-1)?.when ?? ""))
              throw Error("Case Else must come last");
            arms.push({ when: arm[1], at: j });
          }
        }
        if (j === end || arms[0]?.at !== i + 1)
          throw Error("Expected Case and End Select");
        function matches(clause: string) {
          spend();
          const comparison = clause.match(/^Is\s*(<=|>=|<>|=|<|>)\s*(.+)$/i);
          if (comparison) {
            const rhs = value(comparison[2]);
            switch (comparison[1]) {
              case "<":
                return subject < rhs;
              case ">":
                return subject > rhs;
              case "<=":
                return subject <= rhs;
              case ">=":
                return subject >= rhs;
              case "<>":
                return subject !== rhs;
              default:
                return subject === rhs;
            }
          }
          const range = clause.match(
            /^(.+?)\s+To\s+(?=(?:[^"]*"[^"]*")*[^"]*$)(.+)$/i,
          );
          return range
            ? subject >= value(range[1]) && subject <= value(range[2])
            : subject === value(clause);
        }
        for (const [k, arm] of arms.entries()) {
          // Ignore commas within string literals and function arguments.
          let quoted = false,
            nesting = 0,
            start = 0,
            pass = /^else$/i.test(arm.when);
          for (let a = 0; !pass && a <= arm.when.length; a++) {
            const c = arm.when[a];
            if (c === '"') quoted = !quoted;
            if (quoted) continue;
            if (c === "(") nesting++;
            if (c === ")") nesting--;
            if (!nesting && (c === "," || c == null)) {
              pass = matches(arm.when.slice(start, a).trim());
              start = a + 1;
            }
          }
          if (pass) {
            const signal = run(arm.at + 1, arms[k + 1]?.at ?? j, depth + 1);
            if (signal) return signal;
            break;
          }
        }
        i = j;
        continue;
      }
      const call = line.match(/^Call\s+(\w+)\s*(\(.*\))?$/i);
      if (call) {
        if (!call[2] || /^\(\s*\)$/.test(call[2]))
          invoke(call[1].toLowerCase(), [], "sub");
        else {
          let nesting = 0,
            quoted = false,
            start = 1;
          const args = [],
            names = [];
          for (let k = 1; k < call[2].length; k++) {
            const c = call[2][k];
            if (c === '"') quoted = !quoted;
            if (quoted) continue;
            if (!nesting && (c === "," || c === ")")) {
              const arg = call[2].slice(start, k).trim();
              names.push(arg.toLowerCase());
              args.push(value(arg));
              start = k + 1;
              if (c === ")" && start !== call[2].length)
                throw Error("Invalid Call");
            } else if (c === "(") nesting++;
            else if (c === ")") nesting--;
          }
          if (start !== call[2].length) throw Error("Invalid Call");
          invoke(call[1].toLowerCase(), args, "sub", names);
        }
        continue;
      }
      const exit = line.match(/^Exit\s+(Do|For|Sub|Function)$/i);
      if (exit) return exit[1].toLowerCase();
      const loop = line.match(/^Do(?:\s+(While|Until)\s+(.+))?$/i);
      if (loop) {
        let j = i + 1,
          level = 1;
        for (; j < end; j++) {
          spend();
          if (/^Do(?:\s|$)/i.test(lines[j])) level++;
          if (/^Loop(?:\s|$)/i.test(lines[j]) && !--level) break;
        }
        const tail =
          j < end && lines[j].match(/^Loop(?:\s+(While|Until)\s+(.+))?$/i);
        if (!tail || (loop[1] && tail[1]))
          throw Error("Use a matching Loop and at most one condition");
        const repeat = (m) =>
          !m[1] || condition(m[2]) === (m[1].toLowerCase() === "while");
        while (repeat(loop)) {
          spend();
          const signal = run(i + 1, j, depth + 1);
          if (signal === "do") break;
          if (signal) return signal;
          if (!repeat(tail)) break;
        }
        i = j;
        continue;
      }
      const branch = line.match(/^If\s+(.+?)\s+Then$/i);
      if (branch) {
        const arms = [{ test: branch[1], at: i }];
        let j = i + 1,
          level = 1;
        for (; j < end; j++) {
          spend();
          if (/^If\s+.+\s+Then$/i.test(lines[j])) level++;
          if (/^End\s+If$/i.test(lines[j]) && !--level) break;
          if (level !== 1) continue;
          const alternate = lines[j].match(/^ElseIf\s+(.+?)\s+Then$/i);
          if (alternate || /^Else$/i.test(lines[j])) {
            if (!arms.at(-1).test) throw Error("Else must be the final branch");
            arms.push({ test: alternate?.[1] ?? "", at: j });
          }
        }
        if (j === end) throw Error("Missing End If");
        for (const [k, arm] of arms.entries()) {
          if (!arm.test || condition(arm.test)) {
            const signal = run(arm.at + 1, arms[k + 1]?.at ?? j, depth + 1);
            if (signal) return signal;
            break;
          }
        }
        i = j;
        continue;
      }
      let m = line.match(
        /^Dim\s+(\w+)(?: As (Long|Integer|Double|String|Variant))?$/i,
      );
      if (m) {
        assign(m[1].toLowerCase(), m[2]?.toLowerCase() === "string" ? "" : 0);
        continue;
      }
      m = line.match(
        /^For\s+(\w+)\s*=\s*(.+?)\s+To\s+(.+?)(?:\s+Step\s+(.+))?$/i,
      );
      if (m) {
        let j = i + 1,
          n = 1;
        for (; j < end; j++) {
          if (/^For /i.test(lines[j])) n++;
          if (/^Next(?:\s+\w+)?$/i.test(lines[j]) && !--n) break;
        }
        if (
          j === end ||
          (lines[j].split(/\s+/)[1] &&
            lines[j].split(/\s+/)[1].toLowerCase() !== m[1].toLowerCase())
        )
          throw Error("Missing matching Next");
        const a = value(m[2]),
          b = value(m[3]),
          step = value(m[4] || "1");
        if (![a, b, step].every(Number.isSafeInteger) || !step)
          throw Error("Use integer loop bounds and a nonzero step");
        for (let k = a; step > 0 ? k <= b : k >= b; k += step) {
          spend();
          assign(m[1].toLowerCase(), k);
          const signal = run(i + 1, j, depth + 1);
          if (signal === "for") break;
          if (signal) return signal;
        }
        i = j;
        continue;
      }
      m = line.match(/^(?:Let\s+)?(\w+)\s*=\s*(.+)$/i);
      if (m) {
        assign(m[1].toLowerCase(), value(m[2]));
        continue;
      }
      m = line.match(
        /^(Range|Cells)\(([^()]*)\)\.(?:(ClearContents)|((?:Value2?|Formula|NumberFormat|Font\.Bold|Font\.Italic))\s*=\s*(.+))$/i,
      );
      if (!m) throw Error("Unsupported statement · " + line.slice(0, 80));
      const r = target(m[1].toLowerCase(), m[2].split(",").map(value)),
        prop = (m[3] || m[4]).toLowerCase(),
        v = m[3] ? "" : value(m[5]);
      editing(s, r);
      if (
        !["string", "number", "boolean"].includes(typeof v) ||
        (typeof v === "number" && !Number.isFinite(v))
      )
        throw Error("Invalid assignment");
      each(r, (k) => {
        spend();
        if (s.cells[k] == null && values[rowNum(k) - 1]?.[column(k)] != null)
          throw Error("Cannot change a spill result");
        if (prop.startsWith("font.")) {
          if (typeof v !== "boolean") throw Error("Use True or False");
          styles[k] = {
            ...styles[k],
            [prop === "font.bold" ? "fontWeight" : "fontStyle"]: v
              ? prop.slice(5)
              : "normal",
          };
        } else if (prop === "numberformat") {
          if (
            typeof v !== "string" ||
            v.length > 120 ||
            String(cells[k]).startsWith("=")
          )
            throw Error("Use a short format on a non-formula cell");
          formats[k] = v;
        } else {
          if (prop === "formula") {
            if (
              typeof v !== "string" ||
              !v.startsWith("=") ||
              /\[|\]|[!|]|https?:|\b(?:WEBSERVICE|HYPERLINK|DDE|RTD|CALL|EXEC)\s*\(/i.test(
                v,
              )
            )
              throw Error("Use a local formula");
            if (formats[k] === "@") delete formats[k];
          } else if (String(v).startsWith("=")) formats[k] = "@";
          setChecked(s, cells, k, v);
        }
        writes.add(k);
      });
    }
  }
  if (entry) invoke(entry, [], "sub");
  else if (run(0, lines.length, 0)) throw Error("Exit outside matching loop");
  if (!writes.size) throw Error("No changes requested");
  return {
    keys: [...writes],
    patch: { cells, styles, formats, macroSource: source },
  };
}
export function Macros({ s, values, change, notice }) {
  const [code, set] = useState(s.macroSource ?? example),
    [preview, show] = useState(null);
  const [sources, loaded] = useState<{ name: string; text: string }[]>([]);
  const ready = preview?.sheet === s && preview.values === values;
  return (
    <details>
      <summary>VBA worksheet macros</summary>
      <p>
        Preview text you trust on the active sheet. Supports Range, Cells,
        variables, Select Case, Do…Loop (While or Until), Exit Do, Exit For,
        For…Next, If…Then…ElseIf…Else…End If, arithmetic, formulas and basic
        formatting. No automatic execution or external access.
      </p>
      <label>
        Import VBA source
        <input
          type="file"
          accept=".bas,.xlsm"
          aria-label="Import VBA source"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            show(null);
            loaded([]);
            try {
              const list = await modules(f);
              loaded(list);
              set(list[0].text);
              show(null);
            } catch (err) {
              notice(err.message);
            }
          }}
        />
      </label>
      {sources.length > 1 && (
        <select
          aria-label="VBA module"
          onChange={(e) => {
            set(sources[+e.target.value].text);
            show(null);
          }}
        >
          {sources.map((s, i) => (
            <option key={i} value={i}>
              {s.name}
            </option>
          ))}
        </select>
      )}
      <small>
        Review the code first. Preview runs Main or the first parameterless Sub
        on the active sheet. Use Call and ByVal for helper procedures.
      </small>
      <textarea
        aria-label="VBA source"
        spellCheck={false}
        style={{ width: "100%", height: 220, fontFamily: "monospace" }}
        maxLength={16000}
        value={code}
        onChange={(e) => {
          set(e.target.value);
          show(null);
        }}
      />
      <button
        onClick={() => {
          show(null);
          try {
            show({ ...executeMacro(code, s, values), sheet: s, values });
          } catch (e) {
            notice(e.message);
          }
        }}
      >
        Preview macro
      </button>
      {ready && (
        <>
          <strong>{preview.keys.length} cells targeted</strong>
          {preview.keys.slice(0, 30).map((k) => (
            <small key={k}>
              {k} · {String(s.cells[k] ?? "∅")} →{" "}
              {String(preview.patch.cells[k] ?? "∅")}{" "}
              {s.styles[k] !== preview.patch.styles[k] ||
              s.formats?.[k] !== preview.patch.formats[k]
                ? "· format"
                : ""}
            </small>
          ))}
          <button
            className="chosen"
            onClick={() => {
              change(preview.patch);
              show(null);
            }}
          >
            Apply macro
          </button>
        </>
      )}
    </details>
  );
}
