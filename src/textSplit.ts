import {
  ArraySize,
  CellError,
  EmptyValue,
  ErrorType,
  FunctionArgumentType as A,
  FunctionPlugin,
  HyperFormula,
  SimpleRangeValue,
} from "hyperformula";

const parameters = [
  { argumentType: A.STRING },
  { argumentType: A.ANY },
  { argumentType: A.ANY, optionalArg: true },
  { argumentType: A.BOOLEAN, defaultValue: false },
  { argumentType: A.NUMBER, defaultValue: 0 },
  { argumentType: A.SCALAR, optionalArg: true },
];
const invalid = () => new CellError(ErrorType.VALUE);
function delimiters(input) {
  if (input == null || input === EmptyValue) return [];
  if (input instanceof SimpleRangeValue && input.width() * input.height() > 128)
    throw invalid();
  const parts =
    input instanceof SimpleRangeValue
      ? input.valuesFromTopLeftCorner()
      : [input];
  return parts.map((v) => {
    if (v instanceof CellError) throw v;
    if (v === EmptyValue || v === "") throw invalid();
    return String(v).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  });
}
function split(
  text: string,
  cols,
  rows,
  skip: boolean,
  mode: number,
  pad,
  shape: boolean,
) {
  if (text.length > 32767 || ![0, 1].includes(mode)) return invalid();
  const horizontal = delimiters(cols),
    vertical = delimiters(rows);
  if (!horizontal.length && !vertical.length) return invalid();
  function cutter(separators: string[]) {
    if (!separators.length) return (value: string) => [value];
    const pattern = separators.join("|");
    if (pattern.length > 4096) throw invalid();
    const re = new RegExp(pattern, mode ? "iu" : "u");
    return (value: string) => {
      const parts = value.split(re);
      return skip ? parts.filter(Boolean) : parts;
    };
  }
  const lines = cutter(vertical)(text).map(cutter(horizontal));
  const width = lines.reduce((n, row) => Math.max(n, row.length), 0);
  if (!width || width > 16384 || width * lines.length > 100000)
    return invalid();
  if (shape) return width + "," + lines.length;
  const fill = pad === undefined ? new CellError(ErrorType.NA) : pad;
  return SimpleRangeValue.onlyValues(
    lines.map((line) =>
      Array.from({ length: width }, (_, i) => line[i] ?? fill),
    ),
  );
}
const base = {
  method: "evaluateSplit",
  vectorizationForbidden: true,
  parameters,
};
class TextSplit extends FunctionPlugin {
  static implementedFunctions: any = {
    TEXTSPLIT: base,
    "HF.SPLITSHAPE": base,
    "HF.SPLITGRID": {
      ...base,
      parameters: [
        { argumentType: A.NUMBER },
        { argumentType: A.NUMBER },
        ...parameters,
      ],
      sizeOfResultArrayMethod: "splitSize",
    },
  };
  splitSize(ast) {
    const [w, h] = ast.args;
    return w?.type === "NUMBER" &&
      h?.type === "NUMBER" &&
      Number.isInteger(w.value) &&
      Number.isInteger(h.value) &&
      w.value > 0 &&
      h.value > 0 &&
      w.value <= 16384 &&
      w.value * h.value <= 100000
      ? new ArraySize(w.value, h.value)
      : ArraySize.error();
  }
  evaluateSplit(ast, state) {
    const name = ast.procedureName;
    return this.runFunction(ast.args, state, this.metadata(name), (...args) => {
      const grid = name === "HF.SPLITGRID" ? args.splice(0, 2) : null;
      const [text, cols, rows, skip, mode, pad] = args;
      try {
        const result = split(
          text,
          cols,
          rows,
          skip,
          mode,
          pad,
          name === "HF.SPLITSHAPE",
        );
        // The dependency pass can see new text before refresh has resized
        // the reserved rectangle. Never put a larger array into that vertex.
        if (
          grid &&
          result instanceof SimpleRangeValue &&
          (result.width() !== grid[0] || result.height() !== grid[1])
        )
          return invalid();
        return result;
      } catch (e) {
        return e instanceof CellError ? e : invalid();
      }
    });
  }
}
HyperFormula.registerFunctionPlugin(TextSplit, {
  enGB: Object.fromEntries(
    Object.keys(TextSplit.implementedFunctions).map((k) => [k, k]),
  ),
});
