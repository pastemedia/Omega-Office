import {
  HyperFormula,
  FunctionPlugin,
  FunctionArgumentType as A,
  CellError,
  ErrorType,
  SimpleRangeValue,
} from "hyperformula";

// These are Excel's numeric error codes, independent of localized display text.
const codes = new Map([
  [ErrorType.DIV_BY_ZERO, 2],
  [ErrorType.VALUE, 3],
  [ErrorType.REF, 4],
  [ErrorType.NAME, 5],
  [ErrorType.NUM, 6],
  [ErrorType.NA, 7],
  [ErrorType.SPILL, 9],
]);
const scalar = { argumentType: A.SCALAR };
class SheetInformation extends FunctionPlugin {
  static implementedFunctions: any = {
    N: { method: "number", parameters: [scalar] },
    TYPE: {
      method: "typeOf",
      parameters: [{ argumentType: A.ANY }],
      vectorizationForbidden: true,
    },
    "ERROR.TYPE": { method: "errorCode", parameters: [scalar] },
  };
  number(ast, state) {
    return this.runFunction(ast.args, state, this.metadata("N"), (value) => {
      if (value instanceof CellError || typeof value === "number") return value;
      return value === true ? 1 : 0;
    });
  }
  errorCode(ast, state) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata("ERROR.TYPE"),
      (value) => {
        const code =
          value instanceof CellError ? codes.get(value.type) : undefined;
        return code ?? new CellError(ErrorType.NA);
      },
    );
  }
  typeOf(ast, state) {
    // ANY propagates errors, SCALAR collapses arrays. TYPE needs both intact.
    if (ast.args.length !== 1) return new CellError(ErrorType.NA);
    const value = this.evaluateAst(ast.args[0], state);
    if (value instanceof CellError) return 16;
    if (value instanceof SimpleRangeValue) return 64;
    if (typeof value === "boolean") return 4;
    if (typeof value === "string") return 2;
    return 1;
  }
}
HyperFormula.registerFunctionPlugin(SheetInformation, {
  enGB: { "ERROR.TYPE": "ERROR.TYPE", N: "N", TYPE: "TYPE" },
});
