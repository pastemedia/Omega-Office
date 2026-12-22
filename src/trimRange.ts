import {
  HyperFormula,
  FunctionPlugin,
  FunctionArgumentType as A,
  SimpleRangeValue,
  CellError,
  ErrorType,
  EmptyValue,
} from "hyperformula";

const mode = {
  argumentType: A.NUMBER,
  defaultValue: 3,
};
class TrimRange extends FunctionPlugin {
  static implementedFunctions: any = {
    TRIMRANGE: {
      method: "trim",
      vectorizationForbidden: true,
      parameters: [{ argumentType: A.RANGE }, mode, mode],
    },
  };
  trim(ast, state) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata("TRIMRANGE"),
      (source: SimpleRangeValue, rows: number, columns: number) => {
        if (ast.args[1]?.type === "EMPTY") rows = 3;
        if (ast.args[2]?.type === "EMPTY") columns = 3;
        if (
          ![rows, columns].every((n) => Number.isInteger(n) && n >= 0 && n <= 3)
        )
          return new CellError(ErrorType.VALUE);
        const h = source.height(),
          w = source.width();
        if (w * h > 100000) return new CellError(ErrorType.VALUE);
        const data = source.data;
        let top = h,
          left = w,
          bottom = -1,
          right = -1;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            if (data[y][x] === EmptyValue) continue;
            top = Math.min(top, y);
            left = Math.min(left, x);
            bottom = Math.max(bottom, y);
            right = Math.max(right, x);
          }
        }
        if (!(rows & 1)) top = 0;
        if (!(rows & 2)) bottom = h - 1;
        if (!(columns & 1)) left = 0;
        if (!(columns & 2)) right = w - 1;
        if (top > bottom || left > right) return new CellError(ErrorType.VALUE);
        return SimpleRangeValue.onlyValues(
          data
            .slice(top, bottom + 1)
            .map((row) =>
              row.slice(left, right + 1).map((v) => (v === EmptyValue ? 0 : v)),
            ),
        );
      },
    );
  }
}
HyperFormula.registerFunctionPlugin(TrimRange, {
  enGB: { TRIMRANGE: "TRIMRANGE" },
});
