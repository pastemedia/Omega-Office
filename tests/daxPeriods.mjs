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
  const source = [
    ["2023-12-31", "West", 90],
    ["2024-01-01", "West", 10],
    ["2024-01-01", "West", 15],
    ["2024-01-02", "West", 20],
    ["2024-02-29", "West", 40],
    ["2024-04-01", "West", 50],
    ["2024-07-01", "West", 60],
    ["2024-01-01", "East", 100],
    ["2024-01-02", "East", 30],
  ];
  const amounts = `Sales total = SUM([Amount])
 Month = TOTALMTD([Sales total],Sales[Day])
 Quarter = TOTALQTD([Sales total],[Day])
 Year = TOTALYTD([Sales total],[Day])
 Fiscal = TOTALYTD([Sales total],[Day],"6/30")
 Days = COUNTROWS(DATESYTD([Day]))
 Earlier = CALCULATE([Sales total],PREVIOUSMONTH([Day]))
 Following = CALCULATE([Sales total],NEXTMONTH([Day]))`;
  const totals = run(source, amounts);
  assert.deepEqual(totals[2], [
    "2024-01-01",
    125,
    125,
    125,
    125,
    215,
    1,
    90,
    40,
  ]);
  assert.deepEqual(totals[3], [
    "2024-01-02",
    50,
    175,
    175,
    175,
    265,
    2,
    90,
    40,
  ]);
  assert.deepEqual(totals[4], [
    "2024-02-29",
    40,
    40,
    215,
    215,
    305,
    3,
    175,
    null,
  ]);
  assert.deepEqual(totals[5], [
    "2024-04-01",
    50,
    50,
    50,
    265,
    355,
    4,
    null,
    null,
  ]);
  assert.deepEqual(totals[6], [
    "2024-07-01",
    60,
    60,
    60,
    325,
    60,
    5,
    null,
    null,
  ]);
  assert.equal(totals.at(-1)[4], 325);
  const matrix = run(source, "YTD = TOTALYTD(SUM([Amount]),[Day])", {
    split: 1,
  });
  assert.deepEqual(matrix[3], ["2024-01-02", 45, 130, 175]);
  const pick = (expr, day = "2024-01-02", data = source) =>
    run(data, "Net = SUM([Amount])\nTest = " + expr, {
      filter: 0,
      match: JSON.stringify(day),
    })[1][2];
  for (const [period, expected] of [
    ["DATESMTD([Day])", 175],
    ["DATESQTD([Day])", 175],
    ['DATESYTD([Day],"6/30")', 265],
    ["PREVIOUSDAY([Day])", 125],
    ["NEXTDAY([Day])", null],
    ["PREVIOUSYEAR([Day])", 90],
    ["PREVIOUSQUARTER([Day])", 90],
    ["NEXTQUARTER([Day])", 50],
    ["NEXTYEAR([Day])", null],
    ["DATEADD([Day],-1,DAY)", 125],
    ["PARALLELPERIOD([Day],1,QUARTER)", 50],
    ["DATESBETWEEN([Day],BLANK(),DATE(2024,1,1))", 215],
    ["DATESBETWEEN([Day],DATE(2024,4,1),BLANK())", 110],
    ["DATESINPERIOD([Day],DATE(2024,1,2),-2,DAY)", 175],
    ["DATESINPERIOD([Day],DATE(2024,1,2),2,DAY)", 50],
    ["DATESINPERIOD([Day],DATE(2024,2,29),-1,MONTH)", 40],
  ])
    assert.equal(pick("CALCULATE([Net]," + period + ")"), expected, period);
  assert.equal(
    pick("CALCULATE([Net],SAMEPERIODLASTYEAR([Day]))", "2024-02-29", [
      ["2023-02-28", "West", 65],
      ["2024-02-29", "West", 2],
    ]),
    65,
  );
  assert.equal(pick("CALCULATE([Net],NEXTYEAR([Day]))", "2023-12-31"), 325);
  assert.equal(pick("CALCULATE([Net],NEXTDAY([Day]))", "2023-12-31"), 125);
  assert.equal(
    pick('TOTALYTD([Net],[Day],FILTER(ALL(Sales),[Area]="West"))'),
    45,
  );
  assert.equal(
    pick('CALCULATE([Net],DATESMTD([Day]),FILTER(Sales,[Area]="East"))'),
    130,
  );
  assert.equal(pick("COUNTROWS(CALCULATETABLE(Sales,DATESMTD([Day])))"), 5);
  const extended = run(
    [
      [45350, "a", 1],
      [45351, "a", 1],
      [45379, "a", 10],
      [45380, "a", 20],
      [45381, "a", 40],
      [45382, "a", 80],
    ],
    "Next = CALCULATE(SUM([Amount]),DATEADD([Day],1,MONTH))",
    { group: 1, filter: 0, match: "45351" },
  );
  assert.equal(extended[1][1], 20);
  const { periodBounds } = await server.ssrLoadModule("/src/daxPeriods.ts");
  const endMonth = periodBounds("DATEADD", new Set([45350, 45351]), [
    1,
    "MONTH",
  ]);
  assert.deepEqual(
    [45378, 45379, 45380, 45381, 45382, 45383].filter(
      (n) => n >= endMonth.low && n <= endMonth.high,
    ),
    [45379, 45380, 45381, 45382],
  );
  const pair = run(
    [
      [45350, "a", 1],
      [45351, "a", 1],
      [45379, "a", 10],
      [45380, "a", 20],
      [45381, "a", 40],
      [45382, "a", 80],
    ],
    "Pair = CALCULATE(SUM([Amount]),DATESBETWEEN([Day],45350,45351))",
    { group: 1 },
  );
  assert.equal(pair[1][1], 2);
  for (const expr of [
    'DATESYTD([Day],"2/30")',
    "DATEADD([Day],1,MONTH)",
    "PARALLELPERIOD([Day],1,DAY)",
    "DATESINPERIOD([Day],45351,1.5,YEAR)",
    "NEXTMONTH([Area])",
  ])
    assert.throws(
      () => run(source, "Invalid = COUNTROWS(" + expr + ")"),
      undefined,
      expr,
    );
  const daily = run(
    Array.from({ length: 1461 }, (_, i) => [43831 + i, "All", 1]),
    "Year = TOTALYTD(SUM([Amount]),[Day])\nMonth = TOTALMTD(SUM([Amount]),[Day])",
  );
  assert.deepEqual(daily[366], [44196, 366, 31]);
  assert.deepEqual(daily[367], [44197, 1, 1]);
  assert.deepEqual(daily.at(-1), ["Grand total", 365, 31]);
  console.log("DAX daily report over 1,461 dates passed");
  console.log(
    "DAX period filters, fiscal totals, leap years, duplicate dates and matrix context passed",
  );
} finally {
  await server.close();
}
