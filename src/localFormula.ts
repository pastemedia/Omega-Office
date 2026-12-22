// Bind Excel local names before passing ordinary formulas to HyperFormula.
// The project keeps the editable expression. Never substitute cell contents.
import { qualifiedName } from "./workbookFunctions";
import { helpers } from "./arrayHelpers";
import { column } from "./coordinates";
type Binding = string | { open: number; scope: Scope; prefix: string };
type Scope = Map<string, Binding>;
const names = /^[\p{L}_\\][\p{L}\p{N}_.\\]*$/u;
const lexical =
  /"(?:[^"]|"")*"|'(?:[^']|'')*'|\[[^\]]*\]|\$?[\p{L}_\\][\p{L}\p{N}_.\\$]*|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|\s+|./gu;
const localCall = /\b(?:_xlfn\.)?(?:LET|LAMBDA|ISOMITTED)\s*\(/i;
export function validName(name: string) {
  const cell = /^([A-Z]{1,3})([1-9]\d{0,6})$/.exec(name);
  return (
    name.length <= 255 &&
    names.test(name) &&
    !/^(?:R|C|R\d*C\d*|TRUE|FALSE)$/.test(name) &&
    !(cell && column(cell[1]) < 16384 && +cell[2] <= 1048576)
  );
}
function plain(token: string) {
  return token.replace(/^_xlpm\./i, "");
}
export function localFormula(
  source: string,
  mode: "calculate" | "write" | "read" = "calculate",
  functions?: ReadonlyMap<string, string>,
  strict = false,
  locals?: ReadonlyMap<string, Map<string, string>>,
  current = "",
) {
  if (
    typeof source !== "string" ||
    (!functions?.size && !locals?.size && !localCall.test(source))
  )
    return source;
  const calc = mode === "calculate";
  if (source.length > 32768) return calc ? "=#VALUE!" : source;
  const tokens: string[] = source.match(lexical) ?? [];
  if (mode === "read") return tokens.map(plain).join("");
  const sourceEnd = tokens.length;
  const global: Scope = new Map();
  const ends = new Map<number, number>();
  const end = new Map<number, number>(),
    commas = new Map<number, number[]>(),
    stack: number[] = [];
  const skip = (i: number) => {
    // Qualified function tokens leave two empty positions before the name.
    while (i < tokens.length && !tokens[i].trim()) i++;
    return i;
  };
  const fail = (): never => {
    throw Error("Unsupported local expression");
  };
  try {
    // Append only referenced definitions, once per name, including forward
    // references. Separate token intervals keep definitions out of cell text.
    if (functions?.size || locals?.size) {
      let total = source.length;
      // Each definition captures the scope where it was declared. A local
      // override at the call site must not alter a workbook function's body.
      const environments = new Map<string, Scope>([[current, global]]);
      const intervals = [{ start: 0, stop: sourceEnd, sheet: current }];
      const compiled = new Map<string, Binding>();
      for (const { start, stop, sheet } of intervals) {
        const scope = environments.get(sheet)!;
        for (let i = start; i < stop; i++) {
          const qualified =
            calc &&
            i + 2 < stop &&
            tokens[i + 1] === "!" &&
            tokens[i - 1] !== "]";
          const target = qualified ? qualifiedName(tokens[i]) : sheet;
          const key = tokens[qualified ? i + 2 : i].toUpperCase();
          const local = locals?.get(target)?.get(key);
          const formula =
            local ?? (!qualified ? functions?.get(key) : undefined);
          if (!formula) continue;
          const owner = local ? target : "";
          const id = owner + "!" + key;
          let name = key;
          if (qualified) {
            name = "@" + id;
            tokens[i] = "";
            tokens[i + 1] = "";
            tokens[i + 2] = name;
            i += 2;
          }
          if (scope.has(name)) continue;
          if (!compiled.has(id)) {
            if ((total += formula.length) > 65536) fail();
            const parts = formula.slice(1).trim().match(lexical) ?? [];
            const offset = tokens.length;
            tokens.push(...parts);
            const open = skip(offset + 1);
            if (
              tokens[offset].toUpperCase() !== "LAMBDA" ||
              tokens[open] !== "("
            )
              fail();
            if (!environments.has(owner)) environments.set(owner, new Map());
            compiled.set(id, {
              open,
              scope: environments.get(owner),
              prefix: tokens[i],
            });
            ends.set(open, tokens.length - 1);
            intervals.push({
              start: offset,
              stop: tokens.length,
              sheet: owner,
            });
          }
          scope.set(name, compiled.get(id));
        }
      }
      if (!global.size && !localCall.test(source)) return source;
    }
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (t === "(" || t === "{") {
        stack.push(i);
        commas.set(i, []);
      }
      if (t === ",") commas.get(stack.at(-1))?.push(i);
      if (t === ")" || t === "}") {
        const start = stack.pop();
        if (start == null || tokens[start] !== (t === ")" ? "(" : "{")) fail();
        end.set(start, i);
      }
    }
    if (stack.length) fail();
    if (strict && end.get(skip(2)) !== sourceEnd - 1) fail();
    for (const [open, close] of ends) if (end.get(open) !== close) fail();
    function args(open: number) {
      const close = end.get(open) ?? fail();
      if (skip(open + 1) === close) return [];
      const cuts = [open, ...commas.get(open), close];
      return cuts.slice(1).map((stop, i) => [cuts[i] + 1, stop] as const);
    }
    // Compile a direct self-reference once, then dispatch it through
    // interpreter frames. Only guarded scalar recursion is supported.
    const active = new Map<number, number>();
    function recursion(binding: Binding, body: readonly [number, number]) {
      if (!calc || typeof binding !== "object" || !body) return false;
      let self = false,
        guard = false;
      for (let i = body[0]; i < body[1]; i++) {
        if (tokens[skip(i + 1)] !== "(") continue;
        const key = tokens[i].toUpperCase();
        if (key === "IF") guard = true;
        if (binding.scope.get(key) === binding) self = true;
      }
      if (self && !guard) fail();
      return self;
    }
    function missingArgument(lo: number, hi: number, scope: Scope) {
      const first = skip(lo);
      if (first === hi) return true;
      if (skip(first + 1) !== hi) return false;
      const param = scope.get(plain(tokens[first]).toUpperCase());
      if (param === "") return true;
      if (typeof param === "string" && /^HF\.RARG\(\d+,\d+\)$/.test(param))
        return param.replace("HF.RARG", "HF.MISSING");
      return false;
    }
    // Bound both nesting and cumulative expansion, including unused bindings.
    let budget = 131072,
      calls = 1024;
    function render(
      start: number,
      stop: number,
      env: Scope,
      depth: number,
    ): string {
      if (depth > 48) fail();
      let text = "";
      for (let i = start; i < stop; i++) {
        const token = tokens[i],
          name = plain(token).toUpperCase(),
          open = skip(i + 1);
        const fn = name.replace(/^_XLFN\./, "");
        let value = token;
        // Excel doubles quotes inside text. The calculation engine expects
        // literal quotes through CHAR and lowercase scientific exponents.
        if (calc && token.startsWith('"') && token.slice(1, -1).includes('""'))
          value =
            '("' + token.slice(1, -1).replaceAll('""', '"&CHAR(34)&"') + '")';
        if (calc && /^[.0-9]/.test(token)) value = token.replace("E", "e");
        const binding = env.get(name);
        const closure =
          typeof binding === "object" && tokens[open] === "(" ? binding : null;
        if (calc && fn === "ISOMITTED" && tokens[open] === "(") {
          const parts = args(open);
          if (parts.length !== 1) fail();
          const missing = missingArgument(parts[0][0], parts[0][1], env);
          value =
            typeof missing === "string"
              ? missing
              : missing
                ? "TRUE()"
                : "FALSE()";
          i = end.get(open);
        } else if (calc && active.size && fn === "IF" && tokens[open] === "(") {
          value = "HF.COND";
        } else if (closure && active.has(closure.open)) {
          const vals = args(open).map(([a, b]) =>
            missingArgument(a, b, env) === true
              ? ""
              : render(a, b, env, depth + 1),
          );
          value =
            "HF.SELF(" + [active.get(closure.open), ...vals].join(",") + ")";
          i = end.get(open);
        } else if (helpers.includes(fn) && tokens[open] === "(" && !closure) {
          if (--calls < 0) fail();
          const id = calls;
          const list = args(open),
            last = list.pop();
          const arity =
            fn === "MAP" ? list.length : fn.startsWith("BY") ? 1 : 2;
          if (
            !last ||
            !list.length ||
            arity > 253 ||
            (fn !== "MAP" && list.length !== arity)
          )
            fail();
          const first = skip(last[0]),
            definition = skip(first + 1);
          const named = env.get(plain(tokens[first]).toUpperCase());
          const ref =
            typeof named === "object" && definition === last[1] ? named : null;
          if (
            !ref &&
            (!/^(?:_xlfn\.)?LAMBDA$/i.test(tokens[first]) ||
              tokens[definition] !== "(" ||
              skip(end.get(definition) + 1) !== last[1])
          )
            fail();
          const supplied = list.map(([lo, hi]) =>
            render(lo, hi, env, depth + 1),
          );
          if (!calc) {
            const expression =
              ref?.prefix ?? render(last[0], last[1], env, depth + 1);
            value = fn + "(" + [...supplied, expression].join(",") + ")";
          } else {
            const parameters = args(ref?.open ?? definition),
              body = parameters.pop();
            if (!body || parameters.length !== arity) fail();
            const recursive = ref && recursion(ref, body);
            const scope = new Map(ref?.scope ?? env),
              seen = new Set<string>();
            parameters.forEach(([a, b], j) => {
              const key = plain(
                tokens.slice(a, b).join("").trim(),
              ).toUpperCase();
              if (!validName(key) || seen.has(key)) fail();
              seen.add(key);
              scope.set(
                key,
                (recursive ? "HF.RARG(" : "HF.LOCALARG(") + id + "," + j + ")",
              );
            });
            if (recursive) active.set(ref.open, id);
            let expression = render(body[0], body[1], scope, depth + 1);
            if (recursive) {
              active.delete(ref.open);
              expression =
                "HF.RECURSIVE(" +
                [
                  id,
                  ...parameters.map(
                    (_, j) => "HF.LOCALARG(" + id + "," + j + ")",
                  ),
                  expression,
                ].join(",") +
                ")";
            }
            if (!expression.trim()) fail();
            value =
              "HF." + fn + "(" + [...supplied, id, expression].join(",") + ")";
          }
          i = end.get(open);
        } else if (closure && !calc) {
          value = closure.prefix;
        } else if (
          closure ||
          ((fn === "LET" || fn === "LAMBDA") && tokens[open] === "(")
        ) {
          if (--calls < 0) fail();
          const list = args(closure?.open ?? open),
            body = list.pop();
          const recursive = closure && recursion(closure, body);
          const frame = calls,
            inputs: string[] = [];
          const inner = new Map(closure?.scope ?? env),
            declared = new Set<string>(),
            formatted: string[] = [];
          let close = end.get(open);
          const call = closure ? open : skip(close + 1);
          const lambda = !!closure || fn === "LAMBDA";
          const actual = lambda && tokens[call] === "(" ? args(call) : null;
          if (
            !body ||
            (!lambda &&
              (!list.length || list.length % 2 || list.length > 252)) ||
            (lambda &&
              (list.length > 253 ||
                (calc && (!actual || actual.length !== list.length))))
          )
            fail();
          for (let j = 0; j < list.length; j += lambda ? 1 : 2) {
            const [a, b] = list[j];
            const id = plain(tokens.slice(a, b).join("").trim()),
              key = id.toUpperCase();
            if (!validName(key) || declared.has(key)) fail();
            declared.add(key);
            const prefix = "_xlpm." + id;
            formatted.push(prefix);
            let bound = prefix;
            if (!lambda || calc) {
              const [lo, hi] = lambda ? actual[j] : list[j + 1];
              if (lambda && missingArgument(lo, hi, env) === true) {
                if (recursive) inputs.push("");
                inner.set(
                  key,
                  recursive ? "HF.RARG(" + frame + "," + j + ")" : "",
                );
                continue;
              }
              const first = skip(lo),
                definition = skip(first + 1);
              if (
                !lambda &&
                /^(?:_xlfn\.)?LAMBDA$/i.test(tokens[first]) &&
                tokens[definition] === "(" &&
                skip(end.get(definition) + 1) === hi
              ) {
                // Capture earlier bindings, so shadowing at the call site
                // cannot change free variables in a local function.
                if (!calc) formatted.push(render(lo, hi, inner, depth + 1));
                inner.set(key, {
                  open: definition,
                  scope: new Map(inner),
                  prefix,
                });
                continue;
              }
              const expr = render(
                lo,
                hi,
                lambda ? env : inner,
                depth + 1,
              ).trim();
              if (!expr) fail();
              if (!lambda) formatted.push(expr);
              if (calc) {
                if (recursive) {
                  inputs.push(expr);
                  inner.set(key, "HF.RARG(" + frame + "," + j + ")");
                  continue;
                }
                // Repeating a volatile call would give different values to one name.
                if (/\b(?:RAND|RANDBETWEEN|RANDARRAY|NOW)\s*\(/i.test(expr))
                  fail();
                bound = /^(?:\d+(?:\.\d+)?|"(?:[^"]|"")*")$/.test(expr)
                  ? expr
                  : "(" + expr + ")";
              }
            }
            inner.set(key, bound);
          }
          if (recursive) active.set(closure.open, frame);
          let result = render(body[0], body[1], inner, depth + 1);
          if (recursive) {
            active.delete(closure.open);
            result =
              "HF.RECURSIVE(" + [frame, ...inputs, result].join(",") + ")";
          }
          if (!result.trim()) fail();
          if (calc) {
            value =
              result.trim() === result &&
              start === i &&
              (lambda ? end.get(call) : close) === stop - 1
                ? result
                : "(" + result + ")";
            if (lambda) close = end.get(call);
          } else value = fn + "(" + [...formatted, result].join(",") + ")";
          i = close;
        } else if (
          env.has(name) &&
          !["(", "!", ":", "["].includes(tokens[open]) &&
          !["!", ":", "#"].includes(tokens[i - 1])
        ) {
          if (typeof binding !== "string") fail();
          value = (binding as string) || "0";
        }
        budget -= value.length;
        if (budget < 0) fail();
        text += value;
      }
      return text;
    }
    const start = source.startsWith("=") ? 1 : 0;
    return source.slice(0, start) + render(start, sourceEnd, global, 0);
  } catch (e) {
    if (strict) throw e;
    return calc ? "=#VALUE!" : source;
  }
}
