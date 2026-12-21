import {
  HyperFormula,
  FunctionPlugin,
  FunctionArgumentType as A,
  CellError,
  ErrorType,
  EmptyValue,
} from "hyperformula";
import { convertUnit } from "./unitConversion";
const number = { argumentType: A.NUMBER },
  text = { argumentType: A.STRING },
  range = { argumentType: A.RANGE };
const missing = () => new CellError(ErrorType.NA);
const compare = new Intl.Collator("en", { sensitivity: "accent" });
class LookupEngineering extends FunctionPlugin {
  static implementedFunctions: any = {
    GESTEP: {
      method: "step",
      parameters: [number, { ...number, defaultValue: 0 }],
    },
    CONVERT: { method: "convert", parameters: [number, text, text] },
    LOOKUP: {
      method: "lookup",
      parameters: [
        { argumentType: A.SCALAR },
        range,
        { ...range, optionalArg: true },
      ],
      enableArrayArithmeticForArguments: true,
      vectorizationForbidden: true,
    },
  };
  step(ast, state) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata("GESTEP"),
      (x, threshold) => +(x >= threshold),
    );
  }
  convert(ast, state) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata("CONVERT"),
      (value, from, to) => {
        const result = convertUnit(value, from, to);
        if (result === undefined) return missing();
        return Number.isFinite(result) ? result : new CellError(ErrorType.NUM);
      },
    );
  }
  lookup(ast, state) {
    return this.runFunction(
      ast.args,
      state,
      this.metadata("LOOKUP"),
      (key, source, output) => {
        const w = source.width(),
          h = source.height(),
          row = w > h,
          length = Math.max(w, h);
        if (
          w * h > 100000 ||
          (output && output.width() * output.height() > 100000)
        )
          return new CellError(ErrorType.VALUE);
        if (
          output &&
          (Math.min(w, h) > 1 ||
            Math.min(output.width(), output.height()) > 1 ||
            output.width() * output.height() !== length)
        )
          return missing();
        // Array form searches the first row of a wide rectangle, otherwise
        // the first column. A sorted vector can contain duplicate thresholds.
        const data = source.data;
        const target = key === EmptyValue ? 0 : (key?.val ?? key);
        let found = -1;
        for (let i = 0; i < length; i++) {
          const raw = row ? data[0][i] : data[i][0],
            v = raw?.val ?? raw;
          if (
            raw === EmptyValue ||
            raw instanceof CellError ||
            typeof v !== typeof target
          )
            continue;
          if (
            typeof v === "string"
              ? compare.compare(v, target) <= 0
              : v <= target
          )
            found = i;
        }
        if (found === -1) return missing();
        const result = output
          ? output.width() > 1
            ? output.data[0][found]
            : output.data[found][0]
          : row
            ? data[h - 1][found]
            : data[found][w - 1];
        return result === EmptyValue ? 0 : result;
      },
    );
  }
}
HyperFormula.registerFunctionPlugin(LookupEngineering, {
  enGB: { LOOKUP: "LOOKUP", CONVERT: "CONVERT", GESTEP: "GESTEP" },
});
