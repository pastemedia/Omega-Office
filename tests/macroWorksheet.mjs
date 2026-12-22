import { worksheetCases } from "./worksheetCases.mjs";
import fs from "node:fs";
import assert from "node:assert/strict";
export function worksheetTests(executeMacro) {
  const empty = { cells: {}, styles: {}, formats: {} };
  const run = (code) => executeMacro(code, empty, []).patch.cells;
  worksheetCases(run);
  const doc = fs.readFileSync("docs/PressSummary.bas", "utf8");
  const data = run(doc);
  assert.deepEqual(
    [data.F1, data.F2, data.F3, data.F4, data.F5],
    [450, 3, 200, 216.67, "Books"],
  );
  assert.equal(run(doc.replace('Match("Held"', 'Match("No match"')).F5, "None");
  const calc = run(`
Dim a As Variant
Range("A1:A3").Value = Application.Transpose(Array(1, 2, 3))
Range("B1:B3").Value = Application.Transpose(Array(10, 20, 30))
a = Range("A1:B3").Value2
Range("D1").Value = Application.WorksheetFunction.VLookup(2, a, 2, False)
Range("D2").Value = Application.HLookup(10,a,3,False)
Range("D3").Value = Application.XLookup(3,Range("A1:A3"),Range("B1:B3"))
Range("D4").Value = WorksheetFunction.SumProduct(Range("A1:A3"),Range("B1:B3"))
Range("D5").Value = WorksheetFunction.CountIfs(Range("A1:A3"),">1",Range("B1:B3"),"<30")
Range("D6").Value = WorksheetFunction.MaxIfs(Range("A1:A3"),Range("B1:B3"),"<30")
Range("D7").Value = WorksheetFunction.SumIf(Range("A1:A3"),">1",Range("B1:B3"))
Range("D8").Value = WorksheetFunction.Percentile_Inc(Range("B1:B3"),0.25)
Range("D9").Value = WorksheetFunction.Proper(WorksheetFunction.Trim("  PRESS  orders  "))
Range("D10").Value = WorksheetFunction.Round(-2.5,0)
Range("D11").Value = IsError(Application.VLookup(42, a, 2, False))
Range("D12").Value = WorksheetFunction.CountBlank(Range("A1:A5"))
Range("D13").Value = WorksheetFunction.Round(WorksheetFunction.Pmt(0, 10, 100),0)
Range("D14").Value = Application.XLookup(4,Range("A1:A3"),Range("B1:B3"),"absent")
Range("D15").Value = WorksheetFunction.Sum(Array(1,2,3))
Range("D16").Value = WorksheetFunction.NetworkDays(DateSerial(2025,1,6),DateSerial(2025,1,10))
Range("D17").Value = WorksheetFunction.RoundUp(0.23,1)
Range("D18").Value = WorksheetFunction.CountIf(Range("A1"),1)
Range("F1:H2").Value = Application.Transpose(a)
`);
  const expected = [
    20,
    30,
    30,
    140,
    1,
    2,
    50,
    15,
    "Press Orders",
    -3,
    true,
    2,
    -10,
    "absent",
    6,
    5,
    0.3,
    1,
  ];
  expected.forEach((v, i) =>
    assert.equal(calc["D" + (i + 1)], v, "D" + (i + 1)),
  );
  assert.deepEqual(
    [calc.F1, calc.G1, calc.H1, calc.F2, calc.G2, calc.H2],
    [1, 2, 3, 10, 20, 30],
  );
  const sheet = {
    ...empty,
    cells: { A1: "=12+8", B1: "=7+8", A2: "key", B2: 4 },
    formats: { B1: "@" },
  };
  const values = [
    [20, "=7+8"],
    ["key", 4],
  ];
  const preview = executeMacro(
    'Range("E1").Value = Application.VLookup(20,Range("A1:B2"),2,False)',
    sheet,
    values,
  );
  assert.equal(preview.patch.cells.E1, "=7+8");
  assert.equal(preview.patch.formats.E1, "@");
  assert.throws(
    () =>
      executeMacro(
        'Range("B2").Value = 900\nRange("E1").Value = WorksheetFunction.Match("missing",Range("A1:A2"),0)',
        sheet,
        values,
      ),
    /returned #N\/A/,
  );
  assert.equal(sheet.cells.B2, 4);
  assert.throws(
    () => run('Range("C1").Value = Application.Run("unknown")'),
    /Unsupported worksheet function/,
  );
  assert.throws(
    () => run('Range("C1").Value = Application.CountIf(Range("A1:A20001"),1)'),
    /size/,
  );
  assert.throws(
    () =>
      run('Range("C1").Value = Application.Match("none",Range("A1:A10"),0)'),
    /returned #N\/A/,
  );
  console.log(
    "VBA worksheet lookups, conditional totals, nested functions, transpose, errors and literal text passed",
  );
}
