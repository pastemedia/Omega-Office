import {
  HyperFormula,
  FunctionPlugin,
  FunctionArgumentType as A,
  SimpleRangeValue,
  ArraySize,
  CellError,
  ErrorType,
  EmptyValue,
} from "hyperformula";

export const helpers = ["MAP", "BYROW", "BYCOL", "REDUCE", "SCAN", "MAKEARRAY"];
const bad = () => new CellError(ErrorType.VALUE);
const limit = 100000;
const any = { argumentType: A.ANY };
function shape(w: number, h: number) {
  return Number.isInteger(w) &&
    Number.isInteger(h) &&
    w > 0 &&
    h > 0 &&
    w * h <= limit
    ? new ArraySize(w, h)
    : ArraySize.error();
}
// The binder converts each lambda parameter to an indexed argument. Its
// body stays in the AST so ordinary references remain graph dependencies.
class ArrayHelpers extends FunctionPlugin {
  static implementedFunctions: any = {
    "HF.LOCALARG": { method: "parameter", parameters: [any, any] },
    ...Object.fromEntries(
      helpers.map((fn) => [
        "HF." + fn,
        {
          method: "applyArray",
          parameters: [any, any, any],
          repeatLastArgs: 1,
          vectorizationForbidden: true,
          ...(fn === "REDUCE" ? {} : { sizeOfResultArrayMethod: "size" }),
        },
      ]),
    ),
  };
  private frames = new Map<number, any[]>();
  private remaining = 0;
  parameter(ast) {
    const [id, pos] = ast.args;
    if (
      id?.type !== "NUMBER" ||
      pos?.type !== "NUMBER" ||
      !Number.isInteger(pos.value)
    )
      return bad();
    return this.frames.get(id.value)?.[pos.value] ?? bad();
  }
  size(ast, state) {
    const name = ast.procedureName.slice(3),
      args = ast.args;
    if (
      args.length < 3 ||
      (name === "MAKEARRAY" &&
        args.slice(0, 2).some((a) => a.type !== "NUMBER"))
    )
      return ArraySize.error();
    if (name === "MAKEARRAY") return shape(args[1].value, args[0].value);
    const input = this.arraySizeForAst(args[name === "SCAN" ? 1 : 0], state);
    return shape(
      name === "BYROW" ? 1 : input.width,
      name === "BYCOL" ? 1 : input.height,
    );
  }
  applyArray(ast, state) {
    const fn = ast.procedureName.slice(3),
      args = ast.args.slice(0, -2),
      id = ast.args.at(-2)?.value,
      body = ast.args.at(-1);
    const fold = fn === "REDUCE" || fn === "SCAN",
      make = fn === "MAKEARRAY";
    if (
      ast.args.at(-2)?.type !== "NUMBER" ||
      !Number.isInteger(id) ||
      this.frames.has(id) ||
      !args.length ||
      args.length > 253 ||
      (fn !== "MAP" && args.length !== (fold || make ? 2 : 1))
    )
      return bad();
    if (!this.frames.size) this.remaining = limit;
    this.frames.set(id, []);
    try {
      const inputs = make
        ? []
        : args.slice(fold ? 1 : 0).map((node) => {
            const v = this.evaluateAst(node, state);
            return v instanceof SimpleRangeValue
              ? v
              : SimpleRangeValue.fromScalar(v);
          });
      const width = make ? args[1].value : inputs[0].width(),
        height = make ? args[0].value : inputs[0].height();
      if (
        !Number.isInteger(width) ||
        !Number.isInteger(height) ||
        width < 1 ||
        height < 1 ||
        width * height * Math.max(1, inputs.length) > this.remaining ||
        inputs.some((v) => v.width() !== width || v.height() !== height)
      )
        return bad();
      this.remaining -= width * height * Math.max(1, inputs.length);
      const rows = fn === "BYCOL" ? 1 : height,
        cols = fn === "BYROW" ? 1 : width;
      const matrices = inputs.map((r) => r.data);
      let acc = fold
        ? args[0].type === "EMPTY"
          ? EmptyValue
          : this.evaluateAst(args[0], state)
        : undefined;
      const output = [];
      for (let y = 0; y < rows; y++) {
        const row = [];
        for (let x = 0; x < cols; x++) {
          // REDUCE without a seed takes the first value as its accumulator.
          if (
            fn === "REDUCE" &&
            x === 0 &&
            y === 0 &&
            args[0].type === "EMPTY"
          ) {
            acc = matrices[0][0][0];
            continue;
          }
          const params = make
            ? [y + 1, x + 1]
            : fold
              ? [acc, matrices[0][y][x]]
              : fn === "BYROW"
                ? [SimpleRangeValue.onlyValues([matrices[0][y]])]
                : fn === "BYCOL"
                  ? [
                      SimpleRangeValue.onlyValues(
                        matrices[0].map((r) => [r[x]]),
                      ),
                    ]
                  : matrices.map((m) => m[y][x]);
          this.frames.set(id, params);
          let value = this.evaluateAst(body, state);
          if (value instanceof SimpleRangeValue) {
            if (value.width() !== 1 || value.height() !== 1) return bad();
            value = value.data[0][0];
          }
          if (value === EmptyValue) value = 0;
          if (fold) acc = value;
          if (fn !== "REDUCE") row.push(value);
        }
        if (fn !== "REDUCE") output.push(row);
      }
      return fn === "REDUCE" ? acc : SimpleRangeValue.onlyValues(output);
    } finally {
      this.frames.delete(id);
    }
  }
}
HyperFormula.registerFunctionPlugin(ArrayHelpers, {
  enGB: Object.fromEntries(
    Object.keys(ArrayHelpers.implementedFunctions).map((k) => [k, k]),
  ),
});
