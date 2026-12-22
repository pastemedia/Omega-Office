// Excel can store the reducer as a one-parameter lambda. Only shorten
// exact calls on that same parameter in the reducer slot.
const reducer =
  /^(SUM|MIN|MAX|COUNT|COUNTA|AVERAGE|MEDIAN|PRODUCT|STDEV\.S|STDEV\.P|VAR\.S|VAR\.P)$/i;
const wrapper =
  /^(?:_xlfn\.)?LAMBDA\(\s*(?:_xlpm\.)?([a-z_]\w*)\s*,\s*(?:_xlfn\.)?([a-z.]+)\(\s*(?:_xlpm\.)?\1\s*\)\s*\)$/i;
export function groupFormula(
  text: string,
  mode: "read" | "write" | "calculate",
) {
  if (!/\b(?:GROUPBY|PIVOTBY)\s*\(/i.test(text)) return text;
  const stack: { slot: number; index: number; start: number }[] = [];
  const edits: [number, number, string][] = [];
  const tokens =
    /"(?:[^"]|"")*"|'(?:[^']|'')*'|\[[^\]]*\]|\b(?:_xlfn\.)?(GROUPBY|PIVOTBY)\s*\(|[(){},]/gi;
  for (const match of text.matchAll(tokens)) {
    const token = match[0],
      pos = match.index;
    if (token.endsWith("(") || token === "{") {
      stack.push({
        slot: match[1] ? (match[1].toUpperCase() === "GROUPBY" ? 2 : 3) : -1,
        index: 0,
        start: pos + token.length,
      });
    } else if (token === "," || token === ")" || token === "}") {
      const frame = stack.at(-1);
      if (!frame) continue;
      if (frame.slot === frame.index) {
        const arg = text.slice(frame.start, pos).trim();
        const name = (wrapper.exec(arg)?.[2] ?? arg).toUpperCase();
        if (reducer.test(name)) {
          const prefix = name.includes(".") ? "_xlfn." : "";
          edits.push([
            frame.start,
            pos,
            mode === "calculate"
              ? '"' + name + '"'
              : mode === "read"
                ? name
                : "_xlfn.LAMBDA(_xlpm.x," + prefix + name + "(_xlpm.x))",
          ]);
        }
      }
      frame.index++;
      frame.start = pos + 1;
      if (token !== ",") stack.pop();
    }
  }
  for (const [start, end, value] of edits.reverse())
    text = text.slice(0, start) + value + text.slice(end);
  return text;
}
