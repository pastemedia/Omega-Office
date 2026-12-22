import assert from "node:assert/strict";
import fs from "node:fs";
export function searchTests(executeMacro) {
  const cells = {
    A1: "job",
    B1: "JOB",
    A2: "job",
    B2: "Job card",
    A3: "*",
    B3: "=2+3",
    A4: "job",
    B4: "?queued",
  };
  const s = { cells, styles: {}, formats: {} };
  const values = [
    ["job", "JOB"],
    ["job", "Job card"],
    ["*", 5],
    ["job", "?queued"],
  ];
  const run = (code) => executeMacro(code, s, values).patch.cells;
  const cases = [
    ['"job"', "$B$1"],
    ['"job", , , xlWhole, xlByColumns', "$A$2"],
    ['"job", MatchCase:=True', "$A$2"],
    ['What:="job",SearchDirection:=xlPrevious', "$A$4"],
    ['"job",After:=Range("A4")', "$A$1"],
    ['"job",After:=Range("A2"),LookAt:=xlWhole', "$A$4"],
    ['"job",After:=Range("A2"),LookAt:=xlPart', "$B$2"],
    ['"~*",LookAt:=xlWhole', "$A$3"],
    ['"~?q"', "$B$4"],
    ['"j?b *"', "$B$2"],
    ["5,LookIn:=xlValues", "$B$3"],
    ['"2+3", LookIn:=xlFormulas', "$B$3"],
    ['"2+3", LookIn:=xlValues', "none"],
    ['"missing"', "none"],
  ];
  for (const [args, expected] of cases) {
    const got = run(`Dim hit As Range
 With Range("A1:B4")
 Set hit = .Find(${args})
 End With
 If hit Is Nothing Then Range("D1").Value = "none" Else Range("D1").Value = hit.Address`);
    assert.equal(got.D1, expected, args);
  }
  const result = run(`Dim r As Range, hit As Range
 If hit Is Nothing Then Range("D1").Value = 1
 Set r = Range("A1:B4")
 Set hit = r.Find("job", LookAt:=xlWhole)
 Set hit = r.FindNext(hit)
 Range("D2").Value=hit.Address
 Set hit = r.FindPrevious(After:=hit)
 Range("D3").Value=hit.Address
 Set hit=Nothing
 If hit Is Nothing Then Range("D4").Value=4
 Range("B4").Value="job"
 Set hit=r.Find("job",SearchDirection:=xlPrevious)
 Range("D5").Value=hit.Address`);
  assert.deepEqual(
    [result.D1, result.D2, result.D3, result.D4, result.D5],
    [1, "$A$2", "$B$1", 4, "$B$4"],
  );
  const sample = fs.readFileSync("docs/FindJobs.bas", "utf8");
  assert.equal(run(sample).O2, 0);
  assert.equal(
    run(
      'Range("N2").Value="PR-01"\nRange("N6").Value="pr-02"\n' +
        sample.split("Sub Main()")[1].split("End Sub")[0],
    ).O2,
    2,
  );
  for (const [call, msg] of [
    ["FindNext()", /Call Find/],
    ['Find("x",After:=Range("B4"))', /single cell/],
    ['Find("x",What:="y")', /repeated/],
    ['Find("x",SearchFormat:=True)', /SearchFormat/],
    ['Find(What:="x",Bad:=True)', /Unknown/],
    ['Find("x",LookIn:=42)', /LookIn/],
  ])
    assert.throws(
      () => run('Range("A1").Value=100\nSet hit=Range("A1:A4").' + call),
      msg,
    );
  assert.throws(
    () => run('Set hit=Range("A1:A1048576").Find("never")'),
    /Macro limit/,
  );
  assert.equal(cells.A1, "job");
  console.log(
    "VBA range searches, named arguments, wraparound, Nothing, wildcard escapes, limits and rollback passed",
  );
}
