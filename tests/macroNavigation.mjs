import { createServer } from "vite";
import assert from "node:assert/strict";
const server = await createServer({
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  appType: "custom",
});
try {
  const { executeMacro } = await server.ssrLoadModule("/src/macros.tsx");
  const s = {
    cells: { A1: "Amount", A2: 15, A3: 0, A5: "bad", C1: 11, D1: 12 },
    styles: {},
    formats: {},
  };
  const values = [["Amount", null, 11, 12], [15], [0], [], ["bad"]];
  const run = (code) => executeMacro(code, s, values).patch.cells;
  const demo = `Option Explicit
Sub Main()
 Dim lastRow As Long, r As Long
 Dim block As Range
 lastRow = Cells(Rows.Count, "A").End(xlUp).Row
 Set block = Range(Cells(2, 1), Cells(lastRow, "A"))
 For Each c In block
   If Not IsEmpty(c.Value) And _
      IsNumeric(c.Value) Then
     If c.Value Mod 2 = 0 Then c.Offset(0, 1).Value = "Even" Else c.Offset(0, 1).Value = "Odd"
   Else
     c.Offset(0, 1).Value = "Then 'Else'"
   End If
 Next c
 r = 1
 While r < lastRow
   r = r + 1
 Wend
 Range("B1").Value = r
End Sub`;
  const output = run(demo);
  assert.deepEqual(
    [output.B1, output.B2, output.B3, output.B4, output.B5],
    [5, "Odd", "Even", "Then 'Else'", "Then 'Else'"],
  );
  const cases = [
    ['Range("A1").End(xlDown).Row', 3],
    ['Range("A3").End(xlDown).Row', 5],
    ['Range("A5").End(xlUp).Row', 3],
    ["Cells(1, Columns.Count).End(xlToLeft).Column", 4],
    ['Range("D1").End(xlToLeft).Column', 3],
    ['Range("A1").End(xlToRight).Column', 3],
    ['Range("C1").End(xlToRight).Column', 4],
    ['Range("C1").End(xlDown).Row', 1048576],
    ['Range("Z1").End(xlToRight).Column', 16384],
    ['Range("B2").End(xlUp).Row', 1],
    ['IsEmpty(Range("A3").Value)', false],
    ['IsEmpty(Range("A4"))', true],
    ['IsNumeric(" 12.5 ")', true],
    ['IsNumeric("")', false],
    ["2 ^ 3 * 4 + 5 Mod 2", 33],
    ["-2 ^ 2", -4],
    ["17 \\ 3 Mod 2", 1],
    ["-7 Mod 3", -1],
    ["CInt(2.5)+CLng(3.5)", 6],
    ["Not 1 = 2 And False Or True", true],
    ["Not 1 = 2", true],
    ["True Xor True", false],
    ["True Eqv False", false],
    ["True Imp False", false],
    ["5 And 3", 1],
    ["Not 0", -1],
    ["2 Or 4", 6],
  ];
  for (const [v, want] of cases)
    assert.equal(run('Range("F1").Value = ' + v).F1, want, v);
  const changed = run(`Range("F1").Value = Cells(Rows.Count, 1).End(xlUp).Row
Range("A5").ClearContents
Range("F2").Value = Cells(Rows.Count, 1).End(xlUp).Row
Range("A1000").Value = 42
Range("F3").Value = Cells(Rows.Count, 1).End(xlUp).Row`);
  assert.deepEqual([changed.F1, changed.F2, changed.F3], [5, 3, 1000]);
  assert.throws(
    () => run('Range("A1").Value = 7\nRange("A2").Value = 5 Mod 0'),
    /Division by zero/,
  );
  assert.equal(s.cells.A1, "Amount");
  assert.throws(
    () => run('Range("A1").Value = False And 1 / 0'),
    /Invalid arithmetic/,
  );
  assert.throws(() => run("While True\nWend"), /Macro limit/);
  assert.throws(() => run("While False"), /Missing Wend/);
  assert.throws(() => run('Range("A1").End(0).Value = 7'), /Expected xlUp/);
  console.log(
    "VBA sparse End, calculated bounds, inline If, logical operators, loops and rollback passed",
  );
} finally {
  await server.close();
}
