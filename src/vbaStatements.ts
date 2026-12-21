// Join explicit continuations and expand single-line branches before matching
// blocks. Quoted text, escaped double quotes and apostrophes stay intact.
export function macroLines(source: string) {
  const lines: string[] = [];
  let pending = "";
  for (const physical of source.split(/\r\n?|\n/)) {
    let quoted = false,
      end = physical.length;
    for (let i = 0; i < end; i++) {
      if (physical[i] === '"') quoted = !quoted;
      if (!quoted && physical[i] === "'") {
        end = i;
        break;
      }
    }
    if (quoted) throw Error("Unterminated VBA string");
    const part = physical.slice(0, end).trim();
    if (!part || /^rem(?:\s|$)/i.test(part)) continue;
    const line = pending + part;
    if (line.length > 2048) throw Error("Statement too long");
    if (/\s_$/.test(line)) {
      pending = line.slice(0, -1);
      continue;
    }
    pending = "";
    if (/^dim\s/i.test(line) && line.includes(",")) {
      const { args: names, rest } = argumentsAt("(" + line.slice(4) + ")");
      if (rest) throw Error("Invalid declaration");
      if (names.some((v) => !v)) throw Error("Expected a variable name");
      lines.push(...names.map((v) => "Dim " + v));
      continue;
    }
    if (/^if\s/i.test(line)) {
      const words = Array.from(
        line.matchAll(/"(?:[^"]|"")*"|\b(?:Then|Else)\b/gi),
      ).filter((m) => m[0][0] !== '"');
      const then = words[0];
      if (then?.[0].toLowerCase() === "then" && then.index + 4 < line.length) {
        const alt = words[1];
        if (words.length > 2 || (alt && alt[0].toLowerCase() !== "else"))
          throw Error("Use a block If for nested branches");
        const yes = line.slice(then.index + 4, alt?.index).trim();
        const no = alt ? line.slice(alt.index + 4).trim() : "";
        if (!yes || (alt && !no)) throw Error("Expected an inline statement");
        lines.push(line.slice(0, then.index + 4), yes);
        if (alt) lines.push("Else", no);
        lines.push("End If");
        continue;
      }
    }
    lines.push(line);
  }
  if (pending) throw Error("Missing continuation line");
  return lines;
}

// VBA converts to integers with ties to even before integer division,
// remainder and bitwise operations. True is represented by all bits set.
export function vbaInteger(value: unknown) {
  const n = value === true ? -1 : Number(value);
  const low = Math.floor(n),
    part = n - low;
  const result = part === 0.5 ? (low % 2 === 0 ? low : low + 1) : Math.round(n);
  if (!Number.isFinite(result) || result < -2147483648 || result > 2147483647)
    throw Error("Expected a 32-bit integer");
  return result;
}
export function logical(op: string, a: unknown, b: unknown) {
  const left = vbaInteger(a),
    right = vbaInteger(b);
  const result =
    op === "and"
      ? left & right
      : op === "or"
        ? left | right
        : op === "xor"
          ? left ^ right
          : op === "eqv"
            ? ~(left ^ right)
            : ~left | right;
  return typeof a === "boolean" && typeof b === "boolean"
    ? Boolean(result)
    : result;
}

// Split a parenthesized argument list, retaining nested calls and quoted commas.
export function argumentsAt(text: string) {
  let depth = 0,
    quoted = false,
    start = 1;
  const args: string[] = [];
  for (let k = 1; k < text.length; k++) {
    const c = text[k];
    if (c === '"') quoted = !quoted;
    if (quoted) continue;
    if (!depth && (c === "," || c === ")")) {
      args.push(text.slice(start, k).trim());
      if (c === ")") return { args, rest: text.slice(k + 1).trim() };
      start = k + 1;
    } else if (c === "(") depth++;
    else if (c === ")") depth--;
  }
  throw Error("Invalid Call");
}
