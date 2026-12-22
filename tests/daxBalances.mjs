import { createServer } from "vite";
import assert from "node:assert/strict";
const server = await createServer({
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  appType: "custom",
});
try {
  const { report } = await server.ssrLoadModule("/src/daxReport.ts");
  const run = (rows, measures, opts = {}) =>
    report([{ name: "Sales" }], [[["Day", "Area", "Amount"], ...rows]], {
      source: "Sales",
      ref: "A1:C" + (rows.length + 1),
      group: 0,
      measures,
      ...opts,
    });
  const data = [
    ["2023-03-31", "West", 3],
    ["2023-12-31", "West", 90],
    ["2024-01-01", "West", 1],
    ["2024-01-31", "West", 10],
    ["2024-02-01", "West", 15],
    ["2024-02-14", "West", 16],
    ["2024-02-14", "East", 30],
    ["2024-02-29", "West", 20],
    ["2024-02-29", "West", 5],
    ["2024-02-29", "East", 50],
    ["2024-03-31", "West", 40],
    ["2024-04-01", "West", 11],
    ["2024-12-31", "West", 100],
    ["2025-03-31", "West", 80],
  ];
  const serial = (s) =>
    (Date.parse(s + "T00:00:00Z") - Date.UTC(1899, 11, 30)) / 86400000;
  const measures = `Balance = SUM([Amount])
 Open = OPENINGBALANCEMONTH([Balance],[Day])
 Close = CLOSINGBALANCEMONTH([Balance],[Day])
 Open Q = OPENINGBALANCEQUARTER([Balance],[Day])
 Close Q = CLOSINGBALANCEQUARTER([Balance],[Day])
 Open Y = OPENINGBALANCEYEAR([Balance],[Day])
 Close Y = CLOSINGBALANCEYEAR([Balance],[Day])
 Open FY = OPENINGBALANCEYEAR([Balance],[Day],,"3/31")
 Close FY = CLOSINGBALANCEYEAR([Balance],[Day],,"3/31")`;
  const pick = (formula, day = "2024-02-14") =>
    run(data, formula, { filter: 0, match: JSON.stringify(day) })[1].slice(1);
  assert.deepEqual(pick(measures), [46, 10, 75, 90, 40, 90, 100, 3, 40]);
  assert.deepEqual(pick(measures, "2024-04-01"), [
    11,
    40,
    null,
    40,
    null,
    90,
    100,
    40,
    80,
  ]);
  const byArea = run(data, measures, {
    filter: 0,
    match: '"2024-02-14"',
    group: 1,
  });
  assert.deepEqual(byArea[1].slice(0, 4), ["West", 16, 10, 25]);
  assert.deepEqual(byArea[2].slice(0, 4), ["East", 30, null, 50]);
  assert.deepEqual(
    pick(`First = FIRSTDATE([Day])
 Last = LASTDATE([Day])
 Start = STARTOFMONTH([Day])
 End = ENDOFMONTH([Day])
 Days = DATEDIFF(STARTOFMONTH([Day]),ENDOFMONTH([Day]),DAY)+1
 Elapsed = LASTDATE([Day])-STARTOFMONTH([Day])
 Quarter = ENDOFQUARTER([Day])
 Yr = ENDOFYEAR([Day],"3/31")
 Feb = CALCULATE(SUM([Amount]),ENDOFMONTH([Day]))
 Days at close = COUNTROWS(ENDOFMONTH([Day]))`),
    [
      serial("2024-02-14"),
      serial("2024-02-14"),
      serial("2024-02-01"),
      serial("2024-02-29"),
      29,
      13,
      serial("2024-03-31"),
      serial("2024-03-31"),
      75,
      1,
    ],
  );
  assert.deepEqual(
    pick(`Stock = SUM([Amount])
 West = CLOSINGBALANCEMONTH([Stock],[Day],[Area]="West")
 East = CLOSINGBALANCEMONTH([Stock],[Day],FILTER(ALL(Sales),[Area]="East"))
 Nested = CALCULATE(CLOSINGBALANCEMONTH([Stock],[Day]),[Area]="West")
 Previous = CALCULATE([Stock],PREVIOUSYEAR([Day],"3/31"))
 Next = CALCULATE([Stock],NEXTYEAR([Day],"3/31"))`),
    [46, 25, 50, 25, 3, 191],
  );
  const segmented = run(
    data,
    `Stock = SUM([Amount])
  All west = CLOSINGBALANCEMONTH([Stock],[Day],[Area]="West")
  Only west = CLOSINGBALANCEMONTH([Stock],[Day],KEEPFILTERS([Area]="West"))
  Quarter = CALCULATE([Stock],ENDOFQUARTER([Day]))
  Fiscal start = STARTOFYEAR([Day],"3/31")
  Start Q = STARTOFQUARTER([Day])`,
    { group: 1, filter: 0, match: '"2024-02-14"' },
  );
  assert.deepEqual(segmented[1], [
    "West",
    16,
    25,
    25,
    40,
    null,
    serial("2024-01-01"),
  ]);
  assert.deepEqual(segmented[2], ["East", 30, 25, null, null, null, null]);
  const { periodBounds } = await server.ssrLoadModule("/src/daxPeriods.ts");
  const feb = new Set([serial("2024-02-29")]);
  for (const [fn, expected] of [
    ["STARTOFYEAR", "2024-02-29"],
    ["OPENINGBALANCEYEAR", "2024-02-28"],
    ["CLOSINGBALANCEYEAR", "2025-02-28"],
  ]) {
    const n = serial(expected);
    assert.deepEqual(periodBounds(fn, feb, ["2/28"]), { low: n, high: n });
  }
  assert.deepEqual(periodBounds("NEXTYEAR", feb, ["2/28"]), {
    low: serial("2025-03-01"),
    high: serial("2026-02-28"),
  });
  for (const expr of [
    'STARTOFMONTH([Day],"3/31")',
    'CLOSINGBALANCEYEAR(SUM([Amount]),[Day],,"2/30")',
    "OPENINGBALANCEQUARTER([Day])",
    "ENDOFYEAR([Area])",
  ])
    assert.throws(() => run(data, "Invalid = " + expr), undefined, expr);
  console.log(
    "DAX month, quarter, year and March fiscal balances, duplicate days, sparse periods and filtered snapshots passed",
  );
} finally {
  await server.close();
}
