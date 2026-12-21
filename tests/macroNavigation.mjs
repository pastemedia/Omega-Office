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
  const grown = run(`Option Base 1
Option Explicit
Sub Main()
  Dim grid() As Variant, col As Long, fixed(-1 To 0, 1 To 2) As Variant
  ReDim grid(-1 To 0, 1)
  grid(-1,1) = "A"
  grid(0,1) = "B"
  ReDim Preserve grid(-1 To 0, UBound(grid,2) + 1)
  grid(-1,2) = "C"
  grid(0,2) = "D"
  Range("E1:F2").Value = grid
  sequence = ""
  For Each item In grid
    sequence = sequence & item
  Next item
  Range("G1").Value = sequence
  ReDim Preserve grid(-1 To 0,1)
  Range("G2").Value = grid(0,1)
  fixed(-1,1) = 5
  Erase fixed
  Range("G3").Value = IsEmpty(fixed(-1,1))
  Erase grid
  ReDim grid(2)
  grid(1) = LBound(grid)
  grid(2) = UBound(grid)
  Range("H1:I1").Value2 = grid
  labels = Array("first","second")
  Range("H2").Value = labels(1)
End Sub`);
  assert.deepEqual(
    [
      grown.E1,
      grown.F1,
      grown.E2,
      grown.F2,
      grown.G1,
      grown.G2,
      grown.G3,
      grown.H1,
      grown.I1,
      grown.H2,
    ],
    ["A", "C", "B", "D", "ABCD", "B", true, 1, 2, "first"],
  );
  assert.equal(
    run('ReDim a(2)\na(0) = 55\nReDim Preserve a(3)\nRange("E1").Value = a(0)')
      .E1,
    55,
  );
  for (const [stmt, error] of [
    ["ReDim a(2,3)\nReDim Preserve a(3,3)", /last upper/],
    ["ReDim a(2)\nReDim Preserve a(1 To 2)", /last upper/],
    ["Dim a(2)\nReDim a(3)", /fixed/],
    ["ReDim a(1 To 0)", /bounds/],
    ["ReDim a(1,1,1)", /dimensions/],
    ["ReDim a(1000000000)", /20,000/],
    ["Dim a()\nx=UBound(a)", /unallocated/],
    ["ReDim a(1 To 15000)\nReDim Preserve a(1 To 16000)", /limit/],
  ])
    assert.throws(() => run('Range("C1").Value = 7\n' + stmt), error);
  assert.equal(s.cells.C1, 11);
  console.log(
    "VBA dynamic arrays, Option Base, preserve, erase and rollback passed",
  );
  assert.equal(
    run(
      'a = Range("A1:D3").Value2\nRange("F1").Value = WorksheetFunction.Sum(a)',
    ).F1,
    38,
  );
  assert.equal(
    run(
      'Sub Main()\na = Range("A1:B2").Value\nRange("F1").Value = Blank(a(1,2))\nEnd Sub\nFunction Blank(ByVal v As Variant)\nBlank = IsEmpty(v)\nEnd Function',
    ).F1,
    true,
  );
  const batch = run(`Sub Main()
  a = Range("A1:D3").Value2
  b = a
  Call Change(a, b)
  Range("F1").Resize(UBound(a), UBound(a, 2)).Value = a
  Range("J1:M3").Value2 = b
  Range("F4").Value = IsEmpty(a(1, 2))
  Range("G4").Value = IsArray(Range("A1").Value)
  Range("H4").Value = IsArray(a)
End Sub
Sub Change(ByRef items As Variant, ByVal saved As Variant)
  saved(1,1) = "ignored"
  For r = LBound(items) To UBound(items, 1)
    items(r, UBound(items, 2)) = items(r, 1)
  Next r
  items(1, 1) = "updated"
End Sub`);
  assert.deepEqual(
    [
      batch.F1,
      batch.I1,
      batch.I2,
      batch.I3,
      batch.J1,
      batch.M1,
      batch.F4,
      batch.G4,
      batch.H4,
    ],
    ["updated", "Amount", 15, 0, "Amount", 12, true, false, true],
  );
  const copied = run('Range("A2:A5").Value2 = Range("A1:A4").Value');
  assert.deepEqual(
    [copied.A2, copied.A3, copied.A4, copied.A5],
    ["Amount", 15, 0, undefined],
  );
  for (const [stmt, error] of [
    ["a(0, 1) = 5", /subscript/],
    ["x = a(1,3)", /subscript/],
    ["x = UBound(a, 3)", /dimension/],
    ['Range("E1:E4").Value = a', /matching/],
    ['Range("A1:B2").Formula = a', /matching/],
    ['Range("A1:B2").Value = a + 1', /indices/],
    ['b = Range("A1:A15000").Value', /limit/],
  ])
    assert.throws(
      () => run('Range("C1").Value = 7\na = Range("A1:B2").Value\n' + stmt),
      error,
    );
  assert.throws(
    () =>
      executeMacro(
        'Range("B1:B3").Value = Range("A1:A3").Value2',
        { ...s, locked: ["B3"] },
        values,
      ),
    /Unlock/,
  );
  assert.equal(s.cells.C1, 11);
  console.log(
    "VBA worksheet arrays, snapshots, bounds, protected writes and rollback passed",
  );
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
