import { createServer } from "vite";
import assert from "node:assert/strict";
const s = await createServer({
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
});
try {
  const { report } = await s.ssrLoadModule("/src/daxReport.ts");
  const values = [
    ["Product", "Region", "Stage", "Sales", "Other"],
    ["Books", "East", "Paid", 100, "West"],
    ["Books", "East", "Paid", 30, "West"],
    ["Books", "West", "Paid", 50, "East"],
    ["Cards", "East", "Paid", 20, "West"],
    ["Cards", "West", "Paid", 60, "East"],
    ["Cards", "West", "Open", 70, "East"],
    ["Books", "East", "Open", 10, "West"],
  ];
  const cfg = {
    source: "Orders",
    ref: "A1:E8",
    group: 0,
    split: 1,
    filter: 2,
    match: '"paid"',
  };
  const matrix = (formula, rows = values) =>
    report([{ name: "Orders" }], [rows], {
      ...cfg,
      measures: "Net = SUM([Sales])\nTest = " + formula,
    })
      .slice(1)
      .map((r) => [r[2], r[4], r[6]]);
  const every = (x) => Array.from({ length: 3 }, () => [x, x, x]);
  const axes = "Orders[Product],Orders[Region]";
  const groups = "SUMMARIZE(Orders," + axes + ")";
  const tuple =
    'TREATAS({("books","EAST"),("Cards","West"),("Books","East"),("Ghost","East")},' +
    axes +
    ")";
  const byPair = [
    [130, 50, 180],
    [20, 60, 80],
    [150, 110, 260],
  ];
  const selected = [
    [130, null, 130],
    [null, 60, 60],
    [130, 60, 190],
  ];
  const check = (formula, expected) =>
    assert.deepEqual(matrix(formula), expected, formula);
  check("COUNTROWS(" + groups + ")", [
    [1, 1, 2],
    [1, 1, 2],
    [2, 2, 4],
  ]);
  check("SUMX(" + groups + ",[Net])", byPair);
  check(
    "SUMX(SUMMARIZE(Orders," + axes + ',"Units", SUM([Sales])), [Units])',
    byPair,
  );
  check("MAXX(SUMMARIZE(Orders," + axes + ',"Units",[Net]),[Units])', [
    [130, 50, 130],
    [20, 60, 60],
    [130, 60, 130],
  ]);
  check("CALCULATE([Net]," + tuple + ")", every(190));
  check("CALCULATE(COUNTROWS(Orders)," + tuple + ")", every(3));
  check("CALCULATE([Net],KEEPFILTERS(" + tuple + "))", selected);
  check(
    "VAR selection = " + tuple + " RETURN CALCULATE([Net],selection)",
    every(190),
  );
  check("COUNTROWS(CALCULATETABLE(Orders," + tuple + "))", every(3));
  check('CALCULATE([Net], TREATAS({"Open"},[Stage]))', [
    [10, null, 10],
    [null, 70, 70],
    [10, 70, 80],
  ]);
  check(
    'CALCULATE([Net], KEEPFILTERS(TREATAS({"Open"},[Stage])))',
    every(null),
  );
  check("CALCULATE([Net],TREATAS(VALUES([Other]),[Region]))", [
    [50, 130, 180],
    [60, 20, 80],
    [110, 150, 260],
  ]);
  check(
    "CALCULATE([Net], TREATAS(SUMMARIZE(FILTER(ALLSELECTED(Orders),[Sales]>=60)," +
      axes +
      ")," +
      axes +
      "))",
    every(190),
  );
  check(
    "CALCULATE([Net], TREATAS(TOPN(1,SUMMARIZE(ALLSELECTED(Orders)," +
      axes +
      "),[Net],DESC)," +
      axes +
      "))",
    every(130),
  );
  check(
    'CALCULATE([Net], TREATAS({"East"},[Region]), TREATAS({"Books"},[Product]))',
    every(130),
  );
  check(
    'CALCULATE(CALCULATE([Net],REMOVEFILTERS([Region])),TREATAS({"East"},[Region]))',
    [
      [180, 180, 180],
      [80, 80, 80],
      [260, 260, 260],
    ],
  );
  check(
    'CALCULATE(CALCULATE([Net],REMOVEFILTERS([Region])),TREATAS({("Books","East")},[Product],[Region]))',
    every(180),
  );
  check(
    'CALCULATE(CALCULATE([Net], [Product]="Cards"),TREATAS({("Books","East")},[Product],[Region]))',
    every(20),
  );
  check(
    "CALCULATE(CALCULATE([Net],REMOVEFILTERS())," + tuple + ")",
    every(340),
  );
  check("CALCULATE(IF(ISFILTERED([Region]),1,0)," + tuple + ")", every(1));
  for (const [formula, re] of [
    ['CALCULATE([Net],TREATAS({("x","y")},[Product]))', /one target/],
    ['CALCULATE([Net],TREATAS({"x"},[Product],[Product]))', /distinct/],
    ["COUNTROWS(SUMMARIZE(Orders,[Stage],[Stage]))", /distinct/],
    ["SUMX(" + groups + ",[Sales])", /projected/],
    ['SUMX(SUMMARIZE(Orders,[Product],"Bad"),[Bad])', /name and expression/],
    [
      "CALCULATE([Net],TREATAS(VALUES([Product]),[Product],[Region]))",
      /matching columns/,
    ],
  ])
    assert.throws(() => matrix(formula), re);
  console.log(
    "DAX SUMMARIZE, projected measures, TREATAS tuples, KEEPFILTERS, TOPN, totals and invalid inputs passed",
  );
} finally {
  await s.close();
}
