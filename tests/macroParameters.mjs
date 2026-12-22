import fs from "node:fs";
import assert from "node:assert/strict";
export function parameterTests(executeMacro) {
  const sheet = { cells: { A1: 7 }, styles: {}, formats: {} };
  const run = (source) => executeMacro(source, sheet, [[7]]).patch.cells;
  const sample = fs.readFileSync("docs/PrintQuote.bas", "utf8");
  const values = run(sample);
  assert.deepEqual(
    [values.O4, values.O5, values.O6, values.O7],
    ["Print quote", "Flyers", 515, 300],
  );
  const result = run(`Option Base 1
 Sub Main()
 Dim baseAmount As Long
 baseAmount=10
 Call Increase(delta:=5, amount:=baseAmount)
 Increase (baseAmount), 7
 Range("B1").Value=baseAmount
 Range("B2").Value=Price(4, , 3)
 Range("B3").Value=Price(4,0)
 Range("B4").Value=Price(Rate:=2, Qty:=Price(2))
 Range("B5").Value=Describe()
 Range("B6").Value=Describe("X, Y", False)
 Range("B7").Value=Pack(4,5,6)
 Range("B8").Value=Pack()
 Range("B9").Value=Year(Stamp())
 Range("B10").Value=OptionalCell()
 Range("B11").Value=OptionalCell(Range("A1"))
 End Sub
 Sub Increase(ByRef amount As Long,Optional ByVal delta As Long=1)
 amount=amount+delta
 End Sub
 Function Price(qty,Optional rate As Variant,Optional discount As Long=0)
 If IsMissing(rate) Then rate=5
 Price=qty*rate-discount
 End Function
 Function Describe(Optional title As String="Print, ""proof"" (A)",Optional enabled As Boolean=True)
 If enabled Then Describe=title Else Describe="off"
 End Function
 Function Pack(ParamArray items() As Variant)
 Pack=0
 For i=LBound(items) To UBound(items)
 Pack=Pack+items(i)*(i+1)
 Next i
 End Function
 Function Stamp(Optional ByVal d As Date=#2024-02-29#) As Date
 Stamp=d
 End Function
 Function OptionalCell(Optional r As Range=Nothing)
 If r Is Nothing Then OptionalCell=0 Else OptionalCell=r.Value
 End Function`);
  assert.deepEqual(
    Array.from({ length: 11 }, (_, i) => result["B" + (i + 1)]),
    [15, 17, 0, 20, 'Print, "proof" (A)', "off", 32, 0, 2024, 0, 7],
  );
  for (const [signature, call, error] of [
    ["x,Optional y=1", "Test()", /Missing required/],
    ["x,Optional y=1", "Test(,2)", /Missing required/],
    ["x,Optional y=1", "Test(x:=2,3)", /named arguments/],
    ["x,Optional y=1", "Test(1,x:=2)", /repeated/],
    ["x,Optional y=1", "Test(1,bad:=2)", /Unknown/],
    ["Optional x,y", "Test(1,2)", /Optional/],
    ['Optional x=Range("A1")', "Test()", /literal/],
    ["Optional x,ParamArray y()", "Test(1,2)", /ParamArray/],
    ["ParamArray y(),x", "Test(1,2)", /ParamArray/],
    ["ParamArray y()", "Test(1, ,2)", /ParamArray/],
    ["Optional x", "Test()", /IsMissing/],
  ])
    assert.throws(
      () =>
        run(`Sub Main()
 Range("A1").Value=0
 Range("B2").Value=${call}
 End Sub
 Function Test(${signature})
 Test=x+1
 End Function`),
      error,
    );
  assert.deepEqual(sheet.cells, { A1: 7 });
  console.log(
    "VBA named calls, Optional defaults, ByRef, IsMissing, ParamArray and rollback passed",
  );
}
