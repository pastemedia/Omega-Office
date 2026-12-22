import {rowTests} from "./macroRows.mjs";
import {worksheetTests} from "./macroWorksheet.mjs";
import { dictionaryTests } from "./macroDictionary.mjs";
import { collectionTests } from "./macroCollection.mjs";
import { parameterTests } from "./macroParameters.mjs";
import { searchTests } from "./macroFind.mjs";
import { createServer } from "vite";
import assert from "node:assert/strict";
const server = await createServer({
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  appType: "custom",
});
try {
  const { executeMacro } = await server.ssrLoadModule("/src/macros.tsx");
  worksheetTests(executeMacro);
  rowTests(executeMacro);
  searchTests(executeMacro);
  parameterTests(executeMacro);
  collectionTests(executeMacro);
  dictionaryTests(executeMacro);
  const s = {
    cells: { A1: "Amount", A2: 15, A3: 0, A5: "bad", C1: 11, D1: 12 },
    styles: {},
    formats: {},
  };
  const values = [["Amount", null, 11, 12], [15], [0], [], ["bad"]];
  const run = (code) => executeMacro(code, s, values).patch.cells;
  const template = {
    ...s,
    cells: {
      ...s.cells,
      B2: '=IF(A2="A2",LOG10(A2),SUM($A2:B$3)+$Z$4+1E3+XFE1)',
      B3: 10,
      B4: 12,
      D2: "=literal",
      D3: 42,
    },
    styles: { B2: { fontWeight: "bold" }, E3: { color: "red" } },
    formats: { B2: "0.00", D2: "@", E3: "0%" },
  };
  const original = structuredClone(template);
  const copy = (code) => executeMacro(code, template, values).patch;
  const filled = copy(`Sub Main()
    Dim src As Range, formulas As Variant
    Set src=Range("B2:B4")
    With src
      .FillDown
      .Copy Destination:=Range("C2")
    End With
    formulas=Range("C2:C4").Formula
    Range("G1").Value=formulas(3,1)
    Range("G2").Value=Range("C3").Formula2
    Range("D2:D3").Copy Range("E2:F5")
    Range("H1").Value="A.Copy and .FillDown"
  End Sub`);
  assert.equal(
    filled.cells.B4,
    '=IF(A4="A2",LOG10(A4),SUM($A4:B$3)+$Z$4+1E3+XFE1)',
  );
  assert.equal(
    filled.cells.C4,
    '=IF(B4="A2",LOG10(B4),SUM($A4:C$3)+$Z$4+1E3+XFE1)',
  );
  assert.equal(filled.cells.G1, filled.cells.C4);
  assert.equal(filled.cells.G2, filled.cells.C3);
  assert.equal(filled.formats.G1, "@");
  assert.equal(filled.formats.C4, "0.00");
  assert.equal(filled.styles.C4.fontWeight, "bold");
  assert.equal(filled.styles.E3, undefined);
  assert.equal(filled.formats.E3, undefined);
  assert.equal(filled.cells.F4, "=literal");
  assert.equal(filled.formats.F4, "@");
  assert.equal(filled.cells.F5, 42);
  assert.equal(filled.cells.H1, "A.Copy and .FillDown");
  const overlap = copy('Range("B3:B4").Copy Destination:=Range("B4")');
  assert.deepEqual([overlap.cells.B4, overlap.cells.B5], [10, 12]);
  const dirs = copy(`Range("H5").Formula="=SUM(H:H,5:5,$A:$B,$2:$3)"
  Range("H3:H5").FillUp
  Range("H3:J5").FillRight
  Range("F3:H5").FillLeft
  Call Range("H3:J5").Rows(2).Copy(Range("H8"))
  Range("H3:J5").Columns(2).Copy Destination:=Cells(3,12)`);
  assert.equal(dirs.cells.J3, "=SUM(J:J,3:3,$A:$B,$2:$3)");
  assert.equal(dirs.cells.F4, "=SUM(F:F,4:4,$A:$B,$2:$3)");
  assert.equal(dirs.cells.I8, "=SUM(I:I,8:8,$A:$B,$2:$3)");
  assert.equal(dirs.cells.L5, "=SUM(L:L,5:5,$A:$B,$2:$3)");
  for (const [statement, extra, error] of [
    ['Range("B2").Copy', {}, /destination range/],
    ['Range("B2:B3").Copy Range("F1:F3")', {}, /multiple/],
    ['Range("B2").Copy Range("A1")', {}, /outside worksheet/],
    ['Range("B3:B4").Copy Range("H2")', { locked: ["H3"] }, /Unlock/],
    [
      'Range("B3:B4").Copy Range("H2")',
      { protect: { sheet: "1" } },
      /Unprotect/,
    ],
    [
      'Range("B3:B4").Copy Range("H2")',
      { validations: { H3: { check: "Number", min: 1, max: 10 } } },
      /Validation failed/,
    ],
    [
      'Range("B2").Copy Range("G2")',
      { cells: { ...template.cells, B2: "=Other!A2" } },
      /local formula/,
    ],
    [
      'Range("B2").Copy Range("D1")',
      { cells: { ...template.cells, D1: undefined } },
      /spill/,
    ],
  ])
    assert.throws(
      () =>
        executeMacro(
          'Range("J9").Value=5\n' + statement,
          { ...template, ...extra },
          values,
        ),
      error,
    );
  assert.deepEqual(template, original);
  console.log(
    "VBA overlap snapshots, four fill directions, mixed references, Formula arrays and rollback passed",
  );
  const textOps = run(`Option Base 1
Option Compare Text
Sub Main()
 Dim labels As Variant
 labels = Split("Press|Prep|Proof||trim|","|")
 Range("H1").Value = LBound(labels)
 Range("H2").Value = UBound(labels)
 Range("H3").Value = Join(Filter(labels,"PR")," / ")
 Range("H4").Value = Join(Filter(labels,"PR",False),":")
 Range("H5").Value = Join(Split("aaXbbxcc","x",2),"|")
 Range("H6").Value = StrComp("APPLE","apple")
 Range("H7").Value = InStr(2,"aAbC","AB",vbTextCompare)
 Range("H8").Value = InStrRev("aBcAbC","bc",,vbUseCompareOption)
 Range("H9").Value = Replace("XAbab","ab","!",2,,vbTextCompare)
 Range("H10").Value = Join(Split("abCabc","AB",,vbBinaryCompare))
 Range("H11").Value = "job-A123" Like "JOB-[a-z]###"
 Range("H12").Value = "abx" Like "a*[!x]"
 Range("H13").Value = "file[1]" Like "*[[]#]"
 If "ÉTÉ" = "été" Then Range("H14").Value = "yes"
 Select Case "Proof"
 Case "proof"
   Range("H15").Value = "selected"
 End Select
 Range("H16").Value = StrComp("ABC","abc",vbBinaryCompare)
 Range("H17").Value = Join(Filter(Array("Hi","there"),"E",,vbTextCompare),"-")
 Range("H18").Value = Join(Split("a b c",,2),";")
 Range("H19").Value = Join(Split("abc",""),"/")
 Range("H20").Value = UBound(Split(""))
 Range("H21").Value = "ABC" Like "*?c"
 Range("H22").Value = InStr(1,"ßO","o",vbTextCompare)
 Range("H23").Value = Not "A1" Like "B#"
 Range("H24").Value = Join(Split("a.*b.*c",".*"),"-")
End Sub`);
  assert.deepEqual(
    Array.from({ length: 24 }, (_, i) => textOps["H" + (i + 1)]),
    [
      0,
      5,
      "Press / Prep / Proof",
      ":trim:",
      "aa|bbxcc",
      0,
      2,
      5,
      "!!",
      "abCabc",
      true,
      false,
      true,
      "yes",
      "selected",
      -1,
      "there",
      "a;b c",
      "abc",
      -1,
      true,
      2,
      true,
      "a-b-c",
    ],
  );
  for (const bad of [
    'Split("A",",",-2)',
    'StrComp("a","b",9)',
    'Join(Range("A1:A2").Value)',
    '"x" Like "[z-a]"',
    '"x" Like "[abc"',
    "Join(Array(Space(20000),Space(20000)))",
  ]) {
    assert.throws(() =>
      run('Range("A2").Value = 999\nRange("H1").Value = ' + bad),
    );
    assert.equal(s.cells.A2, 15);
  }
  console.log(
    "VBA text arrays, comparison modes, Like patterns and rollback passed",
  );
  const calendar = run(`Sub Main()
Dim startDay As Date, delivery As Date
startDay = #1/31/2024 11:45 PM#
delivery = NextMonth(startDay)
Range("F1").Value = Day(delivery)
Range("F2").Value = MonthName(Month(delivery))
Range("F3").Value = WeekdayName(Weekday(delivery,vbMonday),False,vbMonday)
Range("F4").Value = DateDiff("n",delivery,DateAdd("n",30,delivery))
Range("F5").Value = DatePart("q", delivery)
Range("F6").Value = DatePart("y", delivery)
Range("F7").Value = DateDiff("d", delivery, startDay)
Range("F8").Value = DatePart("ww", #1/1/2021#, vbMonday, vbFirstFourDays)
Range("F9").Value = "#1/31/2024#"
Range("F10").Value = IsDate("2025-02-29")
Range("F11").Value = IsDate("2024-02-29")
Range("F12").Value = Hour(DateAdd("n",30,delivery))
Range("F13").Value = Minute(DateAdd("n",30,delivery))
Range("F14").Value = Second(TimeSerial(0,0,61))
Range("F15").Value = Year(DateSerial(2025,1,0))
Range("F16").Value = DateDiff("s", Date + Time, Now())
End Sub
Function NextMonth(ByVal d As Date) As Date
 NextMonth = DateAdd("m", 1, d)
End Function`);
  assert.deepEqual(
    Array.from({ length: 16 }, (_, i) => calendar["F" + (i + 1)]),
    [
      29,
      "February",
      "Thursday",
      30,
      1,
      60,
      -29,
      53,
      "#1/31/2024#",
      false,
      true,
      0,
      15,
      1,
      2024,
      0,
    ],
  );
  for (const [expr, want] of [
    ["DateSerial(2024,3,0)", 45351],
    ['DateValue("2024-02-29 07:15")', 45351],
    ['TimeValue("12:30 PM")', 12.5 / 24],
    ['CDate("2024-02-29 06:00")', 45351.25],
    ['DateDiff("ww",#1/6/2024#,#1/7/2024#,vbMonday)', 0],
    ['DateDiff("ww",#1/6/2024#,#1/7/2024#)', 1],
    ['DateDiff("w",#1/1/2024#,#1/14/2024#)', 1],
    ['DateDiff("yyyy",#12/31/2024#,#1/1/2025#)', 1],
    ['DateDiff("q",#3/31/2024#,#4/1/2024#)', 1],
    ['DateDiff("h",#11:59 PM#, #12:01 AM#)', -23],
    ['Day(DateAdd("yyyy",1,#2/29/2024#))', 28],
    ['Day(DateAdd("m", -1, #3/31/2025#))', 28],
    ["MonthName(9,True)", "Sep"],
    ["Year(DateSerial(29,1,1))", 2029],
    ["Year(DateSerial(30,1,1))", 1930],
    ['IsDate("2/29/1900")', false],
  ])
    assert.equal(run('Range("E1").Value = ' + expr).E1, want, expr);
  for (const expr of [
    'CDate("2025-02-29")',
    'DateAdd("bad",1,45000)',
    'DateDiff("s",#1/1/1901#,#1/1/2024#)',
    "DateSerial(10000,1,1)",
    "Weekday(45000,8)",
    "MonthName(13)",
  ]) {
    assert.throws(() =>
      run('Range("A1").Value = 10\nRange("A2").Value = ' + expr),
    );
    assert.equal(s.cells.A1, "Amount");
  }
  console.log(
    "VBA calendar, date literals, rollover, intervals and rollback passed",
  );
  assert.equal(
    run('Dim d As Date\nd = "2024-02-29"\nRange("E1").Value = d + 1').E1,
    45352,
  );
  assert.throws(
    () => run('Dim d As Date\nd = "2025-02-29"'),
    /Invalid VBA date/,
  );
  assert.equal(run('Range("E1").Value = IsDate(Range("A4"))').E1, false);
  assert.equal(
    run(`Sub Main()
Dim d As Date
d = #12/31/2024#
Call Tomorrow(d)
Range("E1").Value = Year(d)
End Sub
Sub Tomorrow(ByRef d As Date)
d = d + 1
End Sub`).E1,
    2025,
  );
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
