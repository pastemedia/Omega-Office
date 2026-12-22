import { createEngine } from "./engine";
import { letter } from "./coordinates";
import { SheetRange, aggregate } from "./vbaRanges";
import { WorksheetArray } from "./vbaArray";

const totals = new Set(
  "sum average min max count counta product median".split(" "),
);
const allowed = new Set(
  (
    "VLOOKUP HLOOKUP XLOOKUP LOOKUP INDEX MATCH XMATCH TRANSPOSE " +
    "COUNTIF COUNTIFS COUNTBLANK SUMIF SUMIFS SUMPRODUCT AVERAGEIF AVERAGEIFS MAXIFS MINIFS " +
    "ROUND ROUNDDOWN ROUNDUP MROUND CEILING CEILING.MATH FLOOR FLOOR.MATH POWER SQRT PI LOG10 " +
    "SMALL LARGE RANK RANK.EQ RANK.AVG STDEV STDEV.S STDEV.P VAR VAR.S VAR.P " +
    "PERCENTILE PERCENTILE.INC PERCENTILE.EXC QUARTILE QUARTILE.INC QUARTILE.EXC " +
    "TRIM CLEAN PROPER TEXT EXACT " +
    "DAYS DAYS360 EDATE EOMONTH WEEKDAY WEEKNUM NETWORKDAYS NETWORKDAYS.INTL WORKDAY WORKDAY.INTL " +
    "PMT PV FV NPV IRR RATE NPER IPMT PPMT"
  ).split(" "),
);

export class ApplicationError {
  constructor(readonly message: string) {}
}

// Each preview owns an isolated scratch sheet. Formula source consists
// exclusively of approved identifiers and generated cell references.
// Prefix every string with a quote so even "=..." stays worksheet text.
export function worksheetCalls(read, spend) {
  let calc: ReturnType<typeof createEngine>;
  let textBudget = 2000000;
  function literal(v) {
    spend();
    if (v == null) return null;
    if ((typeof v === "number" && Number.isFinite(v)) || typeof v === "boolean")
      return v;
    if (typeof v === "string") {
      if (v.length > 32767 || (textBudget -= v.length) < 0)
        throw Error("Worksheet text limit reached");
      return "'" + v;
    }
    throw Error("Expected a worksheet value, array or range");
  }
  function call(id: string, args: any[]) {
    const direct =
      id.startsWith("application.") &&
      !id.startsWith("application.worksheetfunction.");
    const name = id.split(".").at(-1);
    if (totals.has(name)) return aggregate(name, args, read, spend);
    const fn = name.toUpperCase().replaceAll("_", ".");
    if (!allowed.has(fn)) throw Error("Unsupported worksheet function " + name);
    if (args.length > 255) throw Error("Use up to 255 worksheet arguments");
    for (let i = 0; i < 25; i++) spend();
    calc ??= createEngine([{ name: "Arguments", cells: {} }]);
    let row = 0;
    const refs: string[] = [];
    calc.batch(() => {
      for (const value of args) {
        if (value === undefined) {
          refs.push("");
          continue;
        }
        const range = value instanceof SheetRange ? value.rect : null;
        const array = value instanceof WorksheetArray ? value : null;
        const rows = range
          ? range.bottom - range.y + 1
          : array
            ? array.rows
            : 1;
        const cols = range
          ? range.right - range.x + 1
          : array
            ? array.columns
            : 1;
        if (rows * cols > 20000 || !cols || cols > 16384 || !rows)
          throw Error("Check the worksheet argument size");
        const block = Array.from({ length: rows }, (_, y) =>
          Array.from({ length: cols }, (_, x) => {
            if (range) {
              const col = range.x + x,
                r = range.y + y;
              return literal(read(letter(col) + (r + 1), col, r));
            }
            return literal(array ? array.cell(y, x) : value);
          }),
        );
        calc.setCellContents({ sheet: 0, row, col: 0 }, block);
        const start = "A" + (row + 1);
        row += rows;
        refs.push(
          (array || range) && rows * cols > 1
            ? start + ":" + letter(cols - 1) + row
            : start,
        );
      }
    });
    const result = calc.calculateFormula(
      "=" + fn + "(" + refs.join(",") + ")",
      0,
    );
    const fail = (error) => {
      const message =
        "WorksheetFunction." + name + " returned " + String(error);
      if (direct) return new ApplicationError(message);
      throw Error(message);
    };
    if (Array.isArray(result)) {
      const h = result.length,
        w = result[0]?.length;
      if (!w || h * w > 20000) throw Error("Check the worksheet result size");
      for (const line of result)
        for (const v of line)
          if (v !== null && typeof v === "object") return fail(v);
      if (h === 1 && w === 1) return result[0][0];
      if (h === 1 && fn === "TRANSPOSE")
        return WorksheetArray.vector(result[0], 1, spend);
      const data = WorksheetArray.allocate(
        [
          { lo: 1, hi: h },
          { lo: 1, hi: w },
        ],
        spend,
      );
      result.forEach((line, y) =>
        line.forEach((v, x) => data.set([y + 1, x + 1], v)),
      );
      return data;
    }
    if (result !== null && typeof result === "object") return fail(result);
    if (typeof result === "string" && result.length > 32767)
      throw Error("Worksheet text limit reached");
    return result;
  }
  return { call, dispose: () => calc?.destroy() };
}
