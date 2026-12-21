import assert from "node:assert/strict";
export function aggregateTests(calculator) {
  const calc = calculator();
  const amounts = {
    name: "Sales",
    cells: {
      A1: 2,
      A2: 4,
      A3: 4,
      A4: 10,
      A5: 20,
      A6: "=SUBTOTAL(9,A1:A5)",
      A7: "=AGGREGATE(9,0,A1:A6)",
      A8: "=1/0",
      B1: "yes",
      B2: "no",
      B3: "no",
      B4: "yes",
      B5: "no",
    },
    rowSettings: { 4: { hidden: true } },
  };
  const cases = [
    ...[
      8,
      5,
      5,
      20,
      2,
      6400,
      Math.sqrt(54),
      Math.sqrt(43.2),
      40,
      54,
      43.2,
      4,
      4,
      10,
      4,
      3,
      4,
      3,
      3,
    ].map((want, i) => {
      const k = [2, 2, 0.125, 1, 0.25, 1][i - 13];
      return [
        `AGGREGATE(${i + 1},0,Sales!A1:A5${k == null ? "" : "," + k})`,
        want,
      ];
    }),
    ...[40, 30, 40, 30, 120, 110, 120, 110].map((want, i) => [
      `AGGREGATE(9,${i},Sales!A1:A7)`,
      want,
    ]),
    ...["#DIV/0!", "#DIV/0!", 40, 30, "#DIV/0!", "#DIV/0!", 120, 110].map(
      (want, i) => [`AGGREGATE(9,${i},Sales!A1:A8)`, want],
    ),
    ["SUBTOTAL(9,Sales!A1:A7)", 40],
    ["AGGREGATE(9,1,Sales!A1,Sales!A4,Sales!A5)", 22],
    ["AGGREGATE(9,0,Sales!A7)", 0],
    ["AGGREGATE(9,4,Sales!A7)", 40],
    ["AGGREGATE(9,6,Sales!A8)", 0],
    ['AGGREGATE(15,6,Sales!A1:A5/(Sales!B1:B5="yes"),2)', 10],
    ["AGGREGATE(14,7,Sales!A1:A5,2)", 4],
    ["AGGREGATE(13,0,Sales!A1:A2)", "#N/A"],
    ["AGGREGATE(18,0,Sales!A1:A5,0)", "#NUM!"],
    ["AGGREGATE(14,0,Sales!A1:A5,6)", "#NUM!"],
    ["AGGREGATE(14,0,Sales!A1:A5)", "#VALUE!"],
    ["AGGREGATE(9,8,Sales!A1:A5)", "#VALUE!"],
    ["AGGREGATE(20,1,Sales!A1:A5)", "#VALUE!"],
  ];
  const summary = {
    name: "Summary",
    cells: Object.fromEntries(
      cases.map(([formula], i) => ["A" + (i + 1), "=" + formula]),
    ),
  };
  const result = calc.run([amounts, summary])[1];
  cases.forEach(([formula, want], i) => {
    const actual = result[i]?.[0];
    if (typeof want === "number" && Math.abs(actual - want) < 1e-9) return;
    assert.equal(actual, want, formula);
  });
  assert.equal(
    calc.run([{ ...amounts, filteredRows: new Set([4]) }, summary])[1][8][0],
    20,
  );
  assert.equal(
    calc.run([
      { ...amounts, cells: { ...amounts.cells, A1: 5 } },
      summary,
    ])[1][8][0],
    43,
  );
  calc.dispose();
  console.log(
    cases.length +
      " AGGREGATE and nested subtotal checks plus filter and edit recalculation passed",
  );
}
