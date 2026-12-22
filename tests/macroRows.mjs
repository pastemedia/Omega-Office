import assert from "node:assert/strict";
import fs from "node:fs";
export function rowTests(executeMacro) {
  const data = [
    ["Keep", "Job", "Copies", "Sheets"],
    ["X", "B", 3, 6],
    ["Y", "A", 2, 4],
    ["Z", "a", 2, 4],
    ["V", "A", 10, 20],
    ["W", "C"],
  ];
  const s = {
    cells: {},
    styles: { C2: { fontWeight: "bold" } },
    formats: { C2: "0.00" },
  };
  data.forEach((row, i) =>
    row.forEach(
      (v, j) =>
        (s.cells["ABCD"[j] + (i + 1)] =
          j === 3 && i ? "=C" + (i + 1) + "*$F$1" : v),
    ),
  );
  const snapshot = structuredClone(s);
  const run = (line, sheet = s) => executeMacro(line, sheet, data).patch;
  const ranked = executeMacro(
    fs.readFileSync("docs/RankOrders.bas", "utf8"),
    { cells: {}, styles: {}, formats: {} },
    [],
  ).patch;
  assert.deepEqual(
    [
      ranked.cells.A2,
      ranked.cells.A3,
      ranked.cells.A4,
      ranked.cells.A5,
      ranked.cells.A6,
      ranked.cells.A7,
      ranked.cells.D5,
      ranked.cells.F2,
    ],
    ["Elm", "Iris", "Rose", "Lily", "Iris", undefined, "=C5*2", 1300],
  );
  const sort =
    'Range("B1:D6").Sort Key1:=Range("C2"), Order1:=xlDescending, Header:=xlYes';
  const a = run(sort, { ...s, extras: { B2: { note: "Keep" } } });
  assert.equal(a.extras.B3.note, "Keep");
  assert.equal(a.extras.B2, undefined);
  assert.deepEqual(
    [
      a.cells.B1,
      a.cells.B2,
      a.cells.C2,
      a.cells.C3,
      a.cells.B4,
      a.cells.B5,
      a.cells.B6,
      a.cells.D3,
      a.cells.A2,
    ],
    ["Job", "A", 10, 3, "A", "a", "C", "=C3*$F$1", "X"],
  );
  assert.equal(a.formats.C3, "0.00");
  assert.equal(a.styles.C3.fontWeight, "bold");
  assert.equal(a.styles.C2, undefined);
  const unique = run('Call Range("B1:D6").RemoveDuplicates(Array(1,2), xlYes)');
  assert.deepEqual(
    [
      unique.cells.B3,
      unique.cells.C4,
      unique.cells.D4,
      unique.cells.B5,
      unique.cells.B6,
      unique.cells.A6,
    ],
    ["A", 10, "=C4*$F$1", "C", undefined, "W"],
  );
  const numbers = executeMacro(
    'Range("B2:C4").Sort Range("C2"), xlAscending, DataOption1:=xlSortTextAsNumbers',
    {
      cells: {
        B2: "First",
        B3: "Second",
        B4: "Third",
        C2: "10",
        C3: "2",
        C4: "3",
      },
      styles: {},
      formats: {},
    },
    [[], [, "First", "10"], [, "Second", "2"], [, "Third", "3"]],
  ).patch;
  assert.equal(numbers.cells.B2, "Second");
  assert.equal(run('Range("B2:D6").RemoveDuplicates 1').cells.B4, "C");
  for (const [arg, msg] of [
    ['Sort Key1:=Range("A1")', /inside/],
    ['Sort Key1:=Range("B2"), Order1:=4', /order/],
    ["RemoveDuplicates Columns:=Array(1,4)", /relative/],
    ["RemoveDuplicates 0", /relative/],
    ["RemoveDuplicates 1, xlGuess", /Header/],
    ['Sort Range("C2"), Orientation:=xlLeftToRight', /top-to-bottom/],
    ['Sort Range("C2"), OrderCustom:=2', /Unsupported/],
  ])
    assert.throws(() => run('Range("B1:D6").' + arg), msg);
  for (const [sheet, msg] of [
    [{ locked: ["C2"] }, /Unlock/],
    [{ protect: { sheet: "1" } }, /Unprotect/],
    [{ merges: ["C3:C4"] }, /Unmerge/],
    [{ cells: { ...s.cells, B2: undefined } }, /spill/],
  ])
    assert.throws(() => run(sort, { ...s, ...sheet }), msg);
  assert.deepEqual(s, snapshot);
  console.log(
    "VBA Sort, RemoveDuplicates, header handling, three keys, formula relocation, styles and protection passed",
  );
}
