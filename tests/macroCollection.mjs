import fs from "node:fs";
import assert from "node:assert/strict";
export function collectionTests(executeMacro) {
  const sheet = { cells: { A1: 25 }, styles: {}, formats: {} };
  const run = (source) => executeMacro(source, sheet, [[25]]).patch.cells;
  const example = run(fs.readFileSync("docs/JobCollection.bas", "utf8"));
  assert.deepEqual(
    [9, 10, 11, 12, 13, 14].map((n) => example["O" + n]),
    ["Print queue", "Rush cards", "Booklets", "Proof", 3, "Rush cards"],
  );
  const reset = run(`Dim list As New Collection
list.Add 44
Set list = Nothing
Range("B1").Value = list.Count
list.Add 22, "cost"
For Each fee In list
 Exit For
Next fee
list.Remove 1
list.Add 33, "cost"
Range("B2").Value = list("cost")`);
  assert.deepEqual([reset.B1, reset.B2], [0, 33]);
  const alias = run(`Option Base 1
Sub Main()
Dim q As Collection, other As Collection
Set q = New Collection
Set other = q
Call q.Add(Item:="Blue, green", Key:="colors")
q.Add Range("A1"), "source"
q.Add 4, , 1
q.Add 7, "extra", , 1
Range("B1").Value = q(1) + q.Item(2)
Range("B2").Value = other("COLORS")
Range("B3").Value = q("source").Value
Call other.Remove(1)
q.Remove Index:="extra"
Range("B4").Value = other.Count
Range("B5").Value = q(1)
Call ResetList(q)
Range("B6").Value = q.Count
Range("B7").Value = other.Count
Set q = Nothing
If q Is Nothing Then Range("B8").Value = "cleared"
End Sub
Sub ResetList(ByRef items As Collection)
Set items = New Collection
items.Add 42
End Sub`);
  assert.deepEqual(
    [1, 2, 3, 4, 5, 6, 7, 8].map((n) => alias["B" + n]),
    [11, "Blue, green", 25, 2, "Blue, green", 1, 2, "cleared"],
  );
  for (const [statement, err] of [
    ['q.Add 2,"KEY"', /unique/],
    ["q.Remove 0", /index/],
    ["q.Add 2, , 1, 1", /Before/],
    ['q.Add 1, Before:="missing"', /not found/],
    ['Range("B1").Value = q', /Collection/],
    ["For Each v In q\nq.Add v\nNext v", /modify/],
    ["q.Add 2, Unknown:=1", /Unknown/],
  ]) {
    assert.throws(
      () => run('Dim q As New Collection\nq.Add 1, "key"\n' + statement),
      err,
    );
  }
  assert.deepEqual(sheet.cells, { A1: 25 });
  console.log(
    "VBA Collection keys, insertion, removal, references, ByRef and invalid operations passed",
  );
}
