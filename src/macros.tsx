import { arrangeRows, rowConstants } from "./vbaRows";
import { ApplicationError, worksheetCalls } from "./vbaFunctions";
import { VbaDictionary } from "./vbaDictionary";
import { VbaCollection } from "./vbaCollection";
import { parameters, Parameter, missing, bindArguments } from "./vbaParameters";
import { finder, findConstants, nothing } from "./vbaFind";
import { copyRange, localFormula } from "./vbaCopy";
import { like, comparison, compareConstants, textFunctions } from "./vbaText";
import {
  parseVbaDate,
  dateConstants,
  dateFunctions,
  vbaCalendar,
} from "./vbaCalendar";
import { arrayBounds, WorksheetArray } from "./vbaArray";
import { argumentsAt, macroLines, vbaInteger } from "./vbaStatements";
import React, { useState } from "react";
import { modules } from "./vbaSource";
import { expression } from "./expressions";
import {
  SheetRange,
  navigation,
  Axis,
  reference,
  region,
  requireRange,
  member,
} from "./vbaRanges";
import { editing, each, setChecked } from "./workbookTools";
import { column, rowNum, COLUMNS } from "./coordinates";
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
  const changed = new Set<string>();
  const cells = { ...s.cells },
    styles = { ...s.styles },
    formats = { ...s.formats },
    extras = { ...s.extras },
    writes = new Set<string>();
  const clock = new Date();
  let budget = 25000;
  let lines = macroLines(source);
  let base = 0;
  let fold = false;
  while (
    /^option\s+(explicit|base\s+[01]|compare\s+(?:text|binary))$/i.test(
      lines[0],
    )
  ) {
    const option = lines.shift();
    if (/compare/i.test(option)) fold = /text$/i.test(option);
    if (/base/i.test(option)) base = Number(option.at(-1));
  }
  function assign(name: string, value: any) {
    const slot = vars.get(name);
    if (slot) slot.value = slot.date ? parseVbaDate(value) : value;
    else vars.set(name, { value });
  }
  const procedures = new Map<
    string,
    {
      kind: string;
      params: Parameter[];
      dateResult: boolean;
      body: string[];
    }
  >();
  let entry = "";
  if (/^(?:(?:private|public)\s+)?(?:sub|function)\s/i.test(lines[0])) {
    for (let i = 0; i < lines.length; i++) {
      const head = lines[i].match(
        /^(?:(?:private|public)\s+)?(sub|function)\s+(\w+)\s*\((.*)\)(?:\s+As\s+(?:String|Double|Long|Integer|Variant|Date|Boolean|Collection))?$/i,
      );
      if (!head) throw Error("Expected Sub or Function declaration");
      const kind = head[1].toLowerCase(),
        name = head[2].toLowerCase();
      const params = parameters(head[3]);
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
      procedures.set(name, {
        kind,
        params,
        dateResult: /\sAs\s+Date$/i.test(head[0]),
        body: lines.slice(start, i),
      });
      if (kind === "sub" && !params.length && (!entry || name === "main"))
        entry = name;
    }
    if (!entry) throw Error("Include a parameterless Sub");
  }
  let calls = 0;
  function invoke(
    id: string,
    args: any[],
    kind: string,
    names: string[] = [],
    labels: string[] = [],
  ) {
    spend();
    const proc = procedures.get(id);
    if (!proc || proc.kind !== kind)
      throw Error("Check " + kind + " " + id + " and its arguments");
    const { ordered, aliases } = bindArguments(
      proc.params,
      args,
      names,
      labels,
      spend,
    );
    if (++calls > 16) throw Error("Procedure call depth exceeded");
    const oldLines = lines,
      oldVars = vars;
    try {
      lines = proc.body;
      vars = new Map(
        proc.params.map((p, i) => {
          const input = ordered[i];
          if (p.rest) return [p.name, { value: input }];
          if (
            input === missing ||
            ((p.range || p.collection || p.dictionary || p.object) &&
              input === nothing)
          ) {
            const slot = p.byRef && oldVars.get(aliases[i]);
            return [p.name, slot || { value: input }];
          }
          if (p.range) requireRange(input);
          if (p.collection && !(input instanceof VbaCollection))
            throw Error("Expected a Collection");
          if (p.dictionary && !(input instanceof VbaDictionary))
            throw Error("Expected a Dictionary");
          if (
            p.object &&
            !(
              input instanceof VbaDictionary ||
              input instanceof VbaCollection ||
              input instanceof SheetRange
            )
          )
            throw Error("Expected an object");
          const value =
            p.range ||
            p.object ||
            input instanceof VbaDictionary ||
            input instanceof VbaCollection ||
            input === null
              ? input
              : input instanceof WorksheetArray
                ? p.byRef
                  ? input
                  : input.copy(spend)
                : scalar(input);
          if (
            p.date &&
            p.byRef &&
            oldVars.has(aliases[i]) &&
            !oldVars.get(aliases[i]).date
          )
            throw Error("Pass a Date variable by reference");
          return [
            p.name,
            p.byRef &&
            oldVars.has(aliases[i]) &&
            (p.range || !(input instanceof SheetRange))
              ? oldVars.get(aliases[i])
              : { value: p.date ? parseVbaDate(value) : value, date: p.date },
          ];
        }),
      );
      const signal = run(0, lines.length, 0);
      if (signal && signal !== kind) throw Error("Exit outside matching block");
      if (kind === "function" && !vars.has(id))
        throw Error("Function did not return a value");
      return proc.dateResult
        ? parseVbaDate(vars.get(id)?.value)
        : vars.get(id)?.value;
    } finally {
      lines = oldLines;
      vars = oldVars;
      calls--;
    }
  }
  const spend = () => {
    if (--budget < 0) throw Error("Macro limit reached");
  };
  const nav = navigation(cells, values, changed, spend);
  function read(key, x, y) {
    if (changed.has(key)) {
      if (String(cells[key]).startsWith("=") && formats[key] !== "@")
        throw Error("Read new formulas after applying changes");
      return cells[key];
    }
    return values[y]?.[x];
  }
  const worksheet = worksheetCalls(read, spend);
  const search = finder(cells, formats, read, scalar, spend);
  function scalar(v) {
    if (v instanceof ApplicationError) throw Error(v.message);
    if (v === missing)
      throw Error("Check IsMissing before using an omitted Variant");
    if (v === nothing) throw Error("Object variable is Nothing");
    if (v instanceof VbaDictionary) throw Error("Use Dictionary.Item or Count");
    if (v instanceof VbaCollection) throw Error("Use Collection.Item or Count");
    if (v instanceof WorksheetArray)
      throw Error("Use row and column indices for an array");
    if (v === null) return 0;
    if (v instanceof Axis) throw Error("Use Rows.Count or Columns.Count");
    if (!(v instanceof SheetRange)) return v;
    const r = v.rect;
    if (r.size !== 1)
      throw Error("Read one cell at a time or use WorksheetFunction");
    return read(r.a, r.x, r.y) ?? 0;
  }
  function value(raw) {
    return scalar(evaluate(raw));
  }
  const textCall = textFunctions(fold, spend, scalar);
  function evaluate(raw) {
    return expression(
      raw,
      scalar,
      (name, params, names, labels) => {
        const id = name.toLowerCase();
        if (id === "ismissing" && params?.length === 1)
          return params[0] === missing;
        if (id === "@is") {
          for (const arg of params)
            if (
              arg !== nothing &&
              !(arg instanceof VbaCollection || arg instanceof VbaDictionary)
            )
              requireRange(arg);
          return params[0] === params[1];
        }
        if ([".find", ".findnext", ".findprevious"].includes(id))
          return search(id, params);
        if (id === "@compare" && params[2] === "like")
          return like(params[0], params[1], fold, spend);
        if (id === "@compare")
          return comparison(params[0], params[1], params[2], fold);
        if (id === "@with") {
          if (!vars.has(id)) throw Error("Use a leading dot inside With");
          return vars.get(id).value;
        }
        if (id.startsWith(".") && params?.[0] instanceof VbaDictionary)
          return params[0].read(id, params.slice(1), scalar);
        if (params && vars.get(id)?.value instanceof VbaDictionary)
          return vars.get(id).value.read(".item", params, scalar);
        if (id.startsWith(".") && params?.[0] instanceof VbaCollection) {
          if (id === ".count" && params.length === 1) return params[0].count;
          if (id === ".item" && params.length === 2)
            return params[0].item(scalar(params[1]));
          throw Error("Expected Collection.Count or Collection.Item(index)");
        }
        if (params && vars.get(id)?.value instanceof VbaCollection) {
          if (params.length !== 1) throw Error("Expected one Collection index");
          return vars.get(id).value.item(scalar(params[0]));
        }
        if (id === ".end" && params?.length === 2)
          return nav.end(params[0], scalar(params[1]));
        if ((id === ".formula" || id === ".formula2") && params.length === 1) {
          const r = requireRange(params[0]);
          const raw = (k, x, y) => cells[k] ?? read(k, x, y) ?? null;
          return r.size === 1
            ? raw(r.a, r.x, r.y)
            : WorksheetArray.capture(r, raw, spend);
        }
        if ((id === ".value" || id === ".value2") && params.length === 1) {
          const r = requireRange(params[0]);
          if (r.size === 1) return read(r.a, r.x, r.y) ?? null;
          return WorksheetArray.capture(r, read, spend);
        }
        if (id.startsWith("."))
          return member(id, params[0], params.slice(1).map(scalar), scalar);
        if (
          params &&
          /^(?:application\.(?:worksheetfunction\.)?|worksheetfunction\.)\w+$/.test(
            id,
          )
        )
          return worksheet.call(id, params);
        if (id === "iserror" && params?.length === 1)
          return params[0] instanceof ApplicationError;
        if (params && vars.get(id)?.value instanceof WorksheetArray)
          return vars.get(id).value.get(params.map(scalar));
        if (id === "isarray" && params?.length === 1)
          return params[0] instanceof WorksheetArray;
        if (
          (id === "lbound" || id === "ubound") &&
          (params?.length === 1 || params?.length === 2)
        ) {
          if (!(params[0] instanceof WorksheetArray))
            throw Error("Expected an array");
          return params[0].bound(
            params.length === 1 ? 1 : scalar(params[1]),
            id === "lbound",
          );
        }
        if (params && id === "array")
          return WorksheetArray.vector(
            params.map((v) => (v === null ? null : scalar(v))),
            base,
            spend,
          );
        if (params && procedures.has(id))
          return invoke(id, params, "function", names, labels);
        if (id === "range" && params?.length === 2) {
          const from = requireRange(params[0]),
            to = requireRange(params[1]);
          return region(
            Math.min(from.x, to.x),
            Math.min(from.y, to.y),
            Math.max(from.right, to.right) - Math.min(from.x, to.x) + 1,
            Math.max(from.bottom, to.bottom) - Math.min(from.y, to.y) + 1,
          );
        }
        if (
          ["isempty", "isnumeric", "isdate"].includes(id) &&
          params?.length === 1
        ) {
          let raw = params[0];
          if (raw instanceof SheetRange) {
            const r = requireRange(raw);
            if (r.size !== 1) throw Error("Expected a single cell");
            raw = read(r.a, r.x, r.y);
          }
          if (id === "isdate") return vbaCalendar(id, [raw], clock);
          if (id === "isempty") return raw == null;
          return (
            typeof raw === "number" ||
            (typeof raw === "string" &&
              raw.trim() !== "" &&
              Number.isFinite(Number(raw)))
          );
        }
        if (params) {
          const result = textCall(id, params);
          if (result !== undefined) return result;
        }
        const args = params?.map(scalar);
        if (!args) {
          if (vars.has(id)) return vars.get(id).value;
          if (procedures.get(id)?.kind === "function")
            return invoke(id, [], "function");
          if (compareConstants.has(id)) return compareConstants.get(id);
          if (dateConstants.has(id)) return dateConstants.get(id);
          if (id === "nothing") return nothing;
          if (rowConstants.has(id)) return rowConstants.get(id);
          if (findConstants.has(id)) return findConstants.get(id);
          if (id === "rows") return new Axis(1048576);
          if (id === "columns") return new Axis(COLUMNS);
          if (id === "xlup") return -4162;
          if (id === "xldown") return -4121;
          if (id === "xltoleft") return -4159;
          if (id === "xltoright") return -4161;
          if (["true", "false"].includes(id)) return id === "true";
        }
        if (dateFunctions.has(id)) return vbaCalendar(id, args ?? [], clock);
        if (
          id === "cells" &&
          args?.length === 2 &&
          typeof args[1] === "string" &&
          /^[a-z]{1,3}$/i.test(args[1])
        )
          args[1] = column(args[1].toUpperCase()) + 1;
        if (id === "range" && args?.length === 1)
          return reference(String(args[0]));
        if (
          id === "cells" &&
          args?.length === 2 &&
          args.every(Number.isSafeInteger)
        )
          return region(args[1] - 1, args[0] - 1);
        if (
          args &&
          ["left", "right", "mid"].includes(id) &&
          (args.length === 2 || (id === "mid" && args.length === 3))
        ) {
          const text = String(args[0]),
            n = +args[1],
            length = +(args[2] ?? text.length);
          if (
            !Number.isSafeInteger(n) ||
            n < (id === "mid" ? 1 : 0) ||
            !Number.isSafeInteger(length) ||
            length < 0
          )
            throw Error("Invalid substring position or length");
          return id === "left"
            ? text.slice(0, n)
            : id === "right"
              ? text.slice(Math.max(0, text.length - n))
              : text.slice(n - 1, n - 1 + length);
        }
        if (args?.length === 1) {
          if (id === "clng" || id === "cint") {
            const n = vbaInteger(args[0]);
            if (id === "cint" && (n < -32768 || n > 32767))
              throw Error("Integer overflow");
            return n;
          }
          if (id === "space") {
            const n = Number(args[0]);
            if (!Number.isSafeInteger(n) || n < 0 || n > 32767)
              throw Error("Invalid space count");
            return " ".repeat(n);
          }
          if (id === "sqr" && +args[0] >= 0) return Math.sqrt(+args[0]);
          if (id === "ltrim") return String(args[0]).trimStart();
          if (id === "rtrim") return String(args[0]).trimEnd();
          if (id === "strreverse")
            return Array.from(String(args[0])).reverse().join("");
          if (id === "int") return Math.floor(+args[0]);
          if (id === "fix") return Math.trunc(+args[0]);
          if (id === "sgn") return Math.sign(+args[0]);
          if (id === "ucase") return String(args[0]).toUpperCase();
          if (id === "lcase") return String(args[0]).toLowerCase();
          if (id === "trim") return String(args[0]).trim();
          if (id === "len") return String(args[0]).length;
          if (id === "abs") return Math.abs(+args[0]);
        }
        throw Error("Unsupported VBA name " + name);
      },
      (id) => procedures.has(id),
    );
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
      const bind = line.match(/^Set\s+(\w+)\s*=\s*(.+)$/i);
      if (bind) {
        const ref = /^New\s+Collection$/i.test(bind[2])
          ? new VbaCollection(spend)
          : /^(?:New\s+(?:Scripting\.)?Dictionary|CreateObject\s*\(\s*"Scripting\.Dictionary"\s*\))$/i.test(
                bind[2],
              )
            ? new VbaDictionary(spend, fold)
            : evaluate(bind[2]);
        if (
          ref !== nothing &&
          !(ref instanceof VbaCollection || ref instanceof VbaDictionary)
        )
          requireRange(ref);
        assign(bind[1].toLowerCase(), ref);
        continue;
      }
      const group = line.match(/^With\s+(.+)$/i);
      if (group) {
        const ref = evaluate(group[1]);
        if (!(ref instanceof VbaCollection || ref instanceof VbaDictionary))
          requireRange(ref);
        let j = i + 1,
          n = 1;
        for (; j < end; j++) {
          spend();
          if (/^With\s+/i.test(lines[j])) n++;
          if (/^End\s+With$/i.test(lines[j]) && !--n) break;
        }
        if (j === end) throw Error("Missing End With");
        const prior = vars.get("@with");
        vars.set("@with", { value: ref });
        try {
          const signal = run(i + 1, j, depth + 1);
          if (signal) return signal;
        } finally {
          if (prior) vars.set("@with", prior);
          else vars.delete("@with");
        }
        i = j;
        continue;
      }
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
          const testOp = clause.match(/^Is\s*(<=|>=|<>|=|<|>)\s*(.+)$/i);
          if (testOp)
            return comparison(subject, value(testOp[2]), testOp[1], fold);
          const range = clause.match(
            /^(.+?)\s+To\s+(?=(?:[^"]*"[^"]*")*[^"]*$)(.+)$/i,
          );
          return range
            ? comparison(subject, value(range[1]), ">=", fold) &&
                comparison(subject, value(range[2]), "<=", fold)
            : comparison(subject, value(clause), "=", fold);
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
      const property = line.match(
        /^(?:Let\s+)?(\w*)\.(CompareMode\s*=|Item\b|Key\b)\s*(.*)$/i,
      );
      if (property) {
        const dict = vars.get(property[1].toLowerCase() || "@with")?.value;
        if (dict instanceof VbaDictionary) {
          dict.change(
            property[2].split(/[\s=]/)[0].toLowerCase(),
            property[3],
            value,
          );
          continue;
        }
      }
      const update = line.match(
        /^(Call\s+)?(\w*)\.(Add|Remove|RemoveAll)\b\s*(.*)$/i,
      );
      if (update) {
        const list = vars.get(update[2].toLowerCase() || "@with")?.value;
        if (list instanceof VbaDictionary) {
          const raw = update[1] ? update[4] : "(" + update[4] + ")";
          list.change(update[3].toLowerCase(), raw, value);
          continue;
        }
        if (!(list instanceof VbaCollection) || /^removeall$/i.test(update[3]))
          throw Error("Expected a Collection");
        const raw = update[1] ? update[4] : "(" + update[4] + ")";
        if (!raw.startsWith("(")) throw Error("Use parentheses with Call");
        list.change(
          update[3].toLowerCase() === "remove",
          raw,
          (code) => {
            const item = evaluate(code);
            if (item instanceof WorksheetArray) return item.copy(spend);
            if (item === missing || item instanceof Axis)
              throw Error("Invalid Collection item");
            return item;
          },
          scalar,
        );
        continue;
      }
      // Match statement methods only outside quoted VBA strings.
      const method = line
        .replace(/"(?:[^"]|"")*"/g, (text) => " ".repeat(text.length))
        .match(/\.(Sort|RemoveDuplicates|Copy|FillDown|FillUp|FillLeft|FillRight)\b/i);
      if (method) {
        const target = line
          .slice(0, method.index)
          .replace(/^Call\s+/i, "")
          .trim();
        const operation = method[1].toLowerCase();
        let args = line.slice(method.index + method[0].length).trim();
        if (args.startsWith("(") && args.endsWith(")"))
          args = args.slice(1, -1).trim();
        if (operation === "sort" || operation === "removeduplicates") {
          const src = target ? evaluate(target) : vars.get("@with")?.value;
          arrangeRows(src, operation, args, {
            s, cells, styles, formats, extras, values, read, writes,
            changed, nav, spend, evaluate, scalar,
          });
          continue;
        }
        if (operation === "copy") {
          args = args.replace(/^Destination\s*:=\s*/i, "");
          if (!args) throw Error("Supply a destination range for Copy");
        } else if (args) throw Error("Fill methods take no arguments");
        const src = target ? evaluate(target) : vars.get("@with")?.value;
        copyRange(src, args ? evaluate(args) : null, operation, {
          s,
          cells,
          styles,
          formats,
          values,
          changed,
          writes,
          nav,
          spend,
        });
        continue;
      }
      const explicit = line.match(/^Call\s+(\w+)\s*(\(.*\))?$/i);
      const bare = line.match(/^(\w+)(?:\s+(.+))?$/);
      const call =
        explicit ||
        (bare && procedures.get(bare[1].toLowerCase())?.kind === "sub"
          ? bare
          : null);
      if (call) {
        const raw = explicit ? call[2] || "()" : "(" + (call[2] || "") + ")";
        const { args, rest } = argumentsAt(raw);
        if (rest) throw Error("Invalid Call");
        if (args.length === 1 && !args[0]) args.pop();
        const labels: string[] = [],
          names: string[] = [];
        const values = args.map((arg) => {
          const named = arg.match(/^([a-z_]\w*)\s*:=\s*(.*)$/i);
          const code = named ? named[2] : arg;
          if (named && !code) throw Error("Expected named argument value");
          labels.push(named?.[1].toLowerCase());
          names.push(code.toLowerCase());
          return code ? evaluate(code) : undefined;
        });
        invoke(call[1].toLowerCase(), values, "sub", names, labels);
        continue;
      }
      const exit = line.match(/^Exit\s+(Do|For|Sub|Function)$/i);
      if (exit) return exit[1].toLowerCase();
      const whileTest = line.match(/^While\s+(.+)$/i);
      if (whileTest) {
        let j = i + 1,
          level = 1;
        for (; j < end; j++) {
          spend();
          if (/^While\s+/i.test(lines[j])) level++;
          if (/^Wend$/i.test(lines[j]) && !--level) break;
        }
        if (j === end) throw Error("Missing Wend");
        while (condition(whileTest[1])) {
          spend();
          const signal = run(i + 1, j, depth + 1);
          if (signal) return signal;
        }
        i = j;
        continue;
      }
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
      const list = line.match(
        /^Dim\s+(\w+)\s+As\s+(New\s+)?(Collection|(?:Scripting\.)?Dictionary)$/i,
      );
      if (list) {
        // As New recreates its object on the first read after Set ... = Nothing.
        const auto = !!list[2];
        const dictionary = /dictionary$/i.test(list[3]);
        let instance: VbaCollection | VbaDictionary | typeof nothing = nothing;
        vars.set(list[1].toLowerCase(), {
          get value() {
            if (auto && instance === nothing)
              instance = dictionary
                ? new VbaDictionary(spend, fold)
                : new VbaCollection(spend);
            return instance;
          },
          set value(next) {
            if (
              next !== nothing &&
              !(next instanceof (dictionary ? VbaDictionary : VbaCollection))
            )
              throw Error(
                dictionary ? "Expected a Dictionary" : "Expected a Collection",
              );
            instance = next;
          },
        });
        continue;
      }
      const declaration = line.match(
        /^(Dim|ReDim)\s+(Preserve\s+)?(\w+)\s*(\(.*\))\s*(?:As\s+Variant)?$/i,
      );
      if (declaration) {
        const [, keyword, preserve, name, bounds] = declaration;
        const fixed = keyword.toLowerCase() === "dim",
          key = name.toLowerCase();
        const prior = vars.get(key)?.value;
        if (fixed && preserve) throw Error("Use Preserve with ReDim");
        if (prior instanceof WorksheetArray && prior.fixed)
          throw Error("Cannot resize a fixed array");
        if (fixed && /^\(\s*\)$/.test(bounds))
          assign(key, WorksheetArray.pending());
        else {
          const { args, rest } = argumentsAt(bounds);
          if (rest) throw Error("Invalid array declaration");
          const shape = arrayBounds(args, base, value);
          assign(
            key,
            WorksheetArray.allocate(
              shape,
              spend,
              preserve && prior instanceof WorksheetArray ? prior : undefined,
              fixed,
            ),
          );
        }
        continue;
      }
      const erase = line.match(/^Erase\s+(\w+)$/i);
      if (erase) {
        const key = erase[1].toLowerCase(),
          array = vars.get(key)?.value;
        if (!(array instanceof WorksheetArray))
          throw Error("Expected an array");
        assign(key, array.erase(spend));
        continue;
      }
      let m = line.match(
        /^Dim\s+(\w+)(?: As (Long|Integer|Double|String|Variant|Date|Boolean|Range|Object))?$/i,
      );
      if (m) {
        if (/^(range|object)$/i.test(m[2])) {
          assign(m[1].toLowerCase(), nothing);
          continue;
        }
        if (m[2]?.toLowerCase() === "date") {
          vars.set(m[1].toLowerCase(), { value: 0, date: true });
          continue;
        }
        assign(
          m[1].toLowerCase(),
          m[2]?.toLowerCase() === "string"
            ? ""
            : m[2]?.toLowerCase() === "boolean"
              ? false
              : 0,
        );
        continue;
      }
      const iterator = line.match(/^For\s+Each\s+(\w+)\s+In\s+(.+)$/i);
      m =
        iterator ||
        line.match(
          /^For\s+(\w+)\s*=\s*(.+?)\s+To\s+(.+?)(?:\s+Step\s+(.+))?$/i,
        );
      if (m) {
        let j = i + 1,
          n = 1;
        for (; j < end; j++) {
          spend();
          if (/^For\s+/i.test(lines[j])) n++;
          if (/^Next(?:\s+\w+)?$/i.test(lines[j]) && !--n) break;
        }
        if (
          j === end ||
          (lines[j].split(/\s+/)[1] &&
            lines[j].split(/\s+/)[1].toLowerCase() !== m[1].toLowerCase())
        )
          throw Error("Missing matching Next");
        if (iterator) {
          const collection = evaluate(iterator[2]);
          if (
            collection instanceof WorksheetArray ||
            collection instanceof VbaCollection ||
            collection instanceof VbaDictionary
          ) {
            for (const item of collection.items()) {
              spend();
              assign(iterator[1].toLowerCase(), item);
              const signal = run(i + 1, j, depth + 1);
              if (signal === "for") break;
              if (signal) return signal;
            }
            i = j;
            continue;
          }
          const ref = requireRange(collection);
          if (ref.size > 20000)
            throw Error("Select up to 20,000 cells for For Each");
          outer: for (let y = ref.y; y <= ref.bottom; y++)
            for (let x = ref.x; x <= ref.right; x++) {
              spend();
              assign(iterator[1].toLowerCase(), region(x, y));
              const signal = run(i + 1, j, depth + 1);
              if (signal === "for") break outer;
              if (signal) return signal;
            }
          i = j;
          continue;
        }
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
      const indexed = line.match(/^(?:Let\s+)?(\w+)\s*(\(.+)$/i);
      const target = indexed && vars.get(indexed[1].toLowerCase())?.value;
      if (target instanceof VbaDictionary) {
        target.change("item", indexed[2], value);
        continue;
      }
      if (target instanceof WorksheetArray) {
        const { args, rest } = argumentsAt(indexed[2]);
        if (!rest.startsWith("=")) throw Error("Expected array assignment");
        const indices = args.map(value);
        const item = evaluate(rest.slice(1).trim());
        target.set(indices, item === null ? null : scalar(item));
        continue;
      }
      m = line.match(/^(?:Let\s+)?(\w+)\s*=\s*(.+)$/i);
      if (m) {
        const destination = vars.get(m[1].toLowerCase())?.value;
        if (destination instanceof WorksheetArray && destination.fixed)
          throw Error("Cannot replace a fixed array");
        const rhs = evaluate(m[2]);
        assign(
          m[1].toLowerCase(),
          rhs instanceof ApplicationError
            ? rhs
            : rhs instanceof WorksheetArray
              ? rhs.copy(spend)
              : rhs === null
                ? null
                : scalar(rhs),
        );
        continue;
      }
      m = line.match(
        /^(.*?)\.(?:(ClearContents)|((?:Value2?|Formula|NumberFormat|Font\.Bold|Font\.Italic))\s*=\s*(.+))$/i,
      );
      if (!m) throw Error("Unsupported statement · " + line.slice(0, 80));
      const r = requireRange(m[1] ? evaluate(m[1]) : vars.get("@with")?.value),
        prop = (m[2] || m[3]).toLowerCase(),
        rhs = m[2] ? "" : evaluate(m[4]);
      if (
        rhs instanceof WorksheetArray &&
        (!["value", "value2"].includes(prop) ||
          rhs.rows !== r.bottom - r.y + 1 ||
          rhs.columns !== r.right - r.x + 1)
      )
        throw Error("Assign an array to a matching Value or Value2 range");
      editing(s, r);
      const single = rhs instanceof WorksheetArray ? null : scalar(rhs);
      each(r, (k, x, y) => {
        spend();
        const v =
          rhs instanceof WorksheetArray
            ? (rhs.cell(y - r.y, x - r.x) ?? "")
            : single;
        if (
          !["string", "number", "boolean"].includes(typeof v) ||
          (typeof v === "number" && !Number.isFinite(v))
        )
          throw Error("Invalid assignment");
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
            localFormula(v);
            if (formats[k] === "@") delete formats[k];
          } else if (String(v).startsWith("=")) formats[k] = "@";
          setChecked(s, cells, k, v);
          changed.add(k);
          nav.invalidate(k);
        }
        writes.add(k);
      });
    }
  }
  try {
    if (entry) invoke(entry, [], "sub");
    else if (run(0, lines.length, 0)) throw Error("Exit outside matching loop");
  } finally {
    worksheet.dispose();
  }
  if (!writes.size) throw Error("No changes requested");
  return {
    keys: [...writes],
    patch: { cells, styles, formats, ...(s.extras ? { extras } : {}), macroSource: source },
  };
}
export function Macros({ s, values, change, notice }) {
  const [code, set] = useState(s.macroSource ?? example),
    [preview, show] = useState(null);
  const [start, page] = useState(0);
  const [sources, loaded] = useState<{ name: string; text: string }[]>([]);
  const ready = preview?.sheet === s && preview.values === values;
  return (
    <details>
      <summary>VBA worksheet macros</summary>
      <p>
        Preview text you trust on the active sheet. Supports Range, Cells, Set,
        With, For Each, Offset, Resize, End, Find, FindNext, FindPrevious, Is
        Nothing, Sort (up to three columns), RemoveDuplicates, Copy Destination, FillDown, FillUp, FillLeft, FillRight,
        Formula reads, Rows.Count, Columns.Count, IsEmpty, IsNumeric,
        two-dimensional Value and Value2 arrays, IsArray, LBound, UBound, Array,
        ReDim Preserve, Erase, WorksheetFunction totals, lookups, conditional
        calculations, rounding and Transpose. Use IsError to check a failed
        Application.Match or Application.VLookup. Supports variables, Select
        Case, While…Wend, Do…Loop (While or Until), Exit Do, Exit For, For…Next,
        single-line and block If statements, logical operators, Mod, arithmetic,
        formulas and basic formatting. Local Subs and Functions accept named
        arguments, Optional defaults, IsMissing, ParamArray and Collection with
        keyed Add, Item, Count and Remove. In-memory Scripting.Dictionary
        supports scalar keys and items, Exists, Keys, Items, CompareMode and
        RemoveAll. Text operations include Split, Join, Filter, Like, StrComp,
        InStrRev, Replace and Space. Use Option Compare Text for
        case-insensitive matching. Date macros support DateSerial, TimeSerial,
        DateAdd, DateDiff, DatePart, CDate, IsDate and weekday names. No
        automatic execution or external access.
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
        on the active sheet. Call helpers with positional or named arguments.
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
            page(0);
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
          {preview.keys.length > 30 && (
            <div className="macroPages">
              <button disabled={!start} onClick={() => page(start - 30)}>
                Previous changes
              </button>
              <span aria-live="polite">
                {start + 1}–{Math.min(start + 30, preview.keys.length)}
              </span>
              <button
                disabled={start + 30 >= preview.keys.length}
                onClick={() => page(start + 30)}
              >
                Next changes
              </button>
            </div>
          )}
          {preview.keys.slice(start, start + 30).map((k) => (
            <small key={k}>
              {k} · {String(s.cells[k] ?? "∅")} →{" "}
              {String(preview.patch.cells[k] ?? "∅")}{" "}
              {s.styles[k] !== preview.patch.styles[k] ||
              s.extras?.[k] !== preview.patch.extras?.[k] ||
              s.formats?.[k] !== preview.patch.formats[k]
                ? "· format"
                : ""}
            </small>
          ))}
          <button onClick={() => show(null)}>Discard preview</button>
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
