import assert from "node:assert/strict";
import fs from "node:fs";
export function dictionaryTests(executeMacro) {
  const sheet = { cells: { A1: 12 }, formats: {}, styles: {} };
  const run = (code) => executeMacro(code, sheet, [[12]]).patch.cells;
  const demo = run(fs.readFileSync("docs/ProductTotals.bas", "utf8"));
  assert.deepEqual(
    [17, 18, 19, 20, 21].map((i) => demo["O" + i]),
    ["Cards", 200, "Posters", 250, 2],
  );
  const result = run(`Option Base 1
Option Compare Text
Dim d As New Scripting.Dictionary
With d
 .CompareMode = vbUseCompareOption
 .Add "A", 2
 Call .Add(Item:=3, Key:="B")
 .Key("a") = "C"
 .Item("b") = 5
End With
Dim k As Variant
k = d.Keys()
Range("B1").Value = LBound(k)
Range("B2").Value = Join(k, ",")
For Each x In d
 d(x) = d(x) * 2
Next x
n = 0
For Each number In d.Items
 n = n + number
Next number
Range("B3").Value = n
Range("B4").Value = d.Item("c")
d.Remove "b"
Range("B5").Value = d.Count
d.RemoveAll
Range("B6").Value = d.Count
d(1) = 12
d("1") = 21
Range("B7").Value = d(1) + d("1")
If IsEmpty(d("missing")) Then Range("B8").Value = d.Count
Set d = Nothing
Range("B9").Value = d.Count`);
  assert.deepEqual(
    Array.from({ length: 9 }, (_, i) => result["B" + (i + 1)]),
    [0, "C,B", 14, 4, 1, 0, 33, 3, 0],
  );
  const more = run(`Sub Main()
Dim d As Scripting.Dictionary
Set d = New Scripting.Dictionary
d.Add "A",1
d.Add "a",2
Dim other As Object
Set other = d
Call Reset(d)
Range("B1").Value = d.Count
Range("B2").Value = other.Count
End Sub
Sub Reset(ByRef d As Scripting.Dictionary)
Set d = New Scripting.Dictionary
End Sub`);
  assert.equal(more.B1, 0);
  assert.equal(more.B2, 2);
  for (const [code, err] of [
    ['d.Add "test",2', /Duplicate/],
    ['d.Key("x")="test"', /not found/],
    ['d.Remove "x"', /not found/],
    ["d.CompareMode = 1", /CompareMode/],
    ["For Each k In d\nd.RemoveAll\nNext k", /change Dictionary/],
    ['Set d = CreateObject("Unrelated.Component")', /Unsupported|Unknown/],
    ['Range("A1").Value = d', /Dictionary/],
  ])
    assert.throws(
      () =>
        run(
          'Dim d As New Dictionary\nd.Add "test",1\nRange("A1").Value=0\n' +
            code,
        ),
      err,
    );
  assert.deepEqual(sheet.cells, { A1: 12 });
  console.log(
    "VBA Dictionary grouping, compare modes, snapshots, aliases, typed parameters and rollback passed",
  );
}
