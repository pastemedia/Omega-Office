import {
  HyperFormula,
  FunctionPlugin,
  FunctionArgumentType as A,
  SimpleRangeValue,
  CellError,
  ErrorType,
} from "hyperformula";
const invalid = () => new CellError(ErrorType.VALUE);
const exceeded = () => new CellError(ErrorType.NUM);
const any = { argumentType: A.ANY };
const omitted = Symbol("omitted argument");
// Only the formula interpreter executes the body. Per-engine call frames are
// restored even on a calculation error, including failures inside nested calls.
class RecursiveLambda extends FunctionPlugin {
  static implementedFunctions: any = {
    "HF.RECURSIVE": {
      method: "invoke",
      parameters: [any, any],
      repeatLastArgs: 1,
    },
    "HF.SELF": { method: "invoke", parameters: [any], repeatLastArgs: 1 },
    "HF.RARG": { method: "argument", parameters: [any, any] },
    "HF.MISSING": { method: "argument", parameters: [any, any] },
    "HF.COND": { method: "conditional", parameters: [any, any, any] },
  };
  private frames = new Map<number, { body: any; params: any[] }>();
  private depth = 0;
  private remaining = 0;
  argument(ast) {
    const [id, index] = ast.args;
    if (
      id?.type !== "NUMBER" ||
      index?.type !== "NUMBER" ||
      !Number.isInteger(index.value)
    )
      return invalid();
    const v = this.frames.get(id.value)?.params[index.value];
    if (v === undefined) return invalid();
    if (ast.procedureName === "HF.MISSING") return v === omitted;
    return v === omitted ? 0 : v;
  }
  conditional(ast, state) {
    const [test, yes, no] = ast.args;
    if (!test || !yes || ast.args.length > 3) return invalid();
    const flag = this.coerceToType(
      this.evaluateAst(test, state),
      { argumentType: A.BOOLEAN },
      state,
    );
    if (flag instanceof CellError) return flag;
    if (typeof flag !== "boolean") return invalid();
    const chosen = flag ? yes : no;
    return chosen ? this.evaluateAst(chosen, state) : false;
  }
  invoke(ast, state) {
    const [key, ...args] = ast.args;
    if (key?.type !== "NUMBER" || !Number.isInteger(key.value))
      return invalid();
    const id = key.value,
      prior = this.frames.get(id);
    const entry = ast.procedureName === "HF.RECURSIVE";
    const body = entry ? args.pop() : prior?.body;
    if (
      !body ||
      args.length > 253 ||
      (!entry && args.length !== prior.params.length)
    )
      return invalid();
    if (!this.depth) this.remaining = 4096;
    if (this.depth >= 48 || --this.remaining < 0) return exceeded();
    this.depth++;
    try {
      const params = args.map((a) => {
        if (a.type === "EMPTY") return omitted;
        if (
          a.type === "FUNCTION_CALL" &&
          a.procedureName === "HF.RARG" &&
          this.argument({ ...a, procedureName: "HF.MISSING" }) === true
        )
          return omitted;
        return this.evaluateAst(a, state);
      });
      this.frames.set(id, { body, params });
      const value = this.evaluateAst(body, state);
      return value instanceof SimpleRangeValue ? invalid() : value;
    } catch (error) {
      if (error instanceof RangeError) return exceeded();
      throw error;
    } finally {
      this.depth--;
      if (prior) this.frames.set(id, prior);
      else this.frames.delete(id);
    }
  }
}
HyperFormula.registerFunctionPlugin(RecursiveLambda, {
  enGB: Object.fromEntries(
    Object.keys(RecursiveLambda.implementedFunctions).map((k) => [k, k]),
  ),
});
