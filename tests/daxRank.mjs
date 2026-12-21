import { createServer } from "vite";
import assert from "node:assert/strict";
const server = await createServer({
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  appType: "custom",
});
try {
  const { report } = await server.ssrLoadModule("/src/daxReport.ts");
  const rows = [
    ["Product", "Region", "Sales"],
    ["Ink", "East", 10],
    ["Pen", "East", 30],
    ["Ink", "West", 20],
    ["Pad", "East", 15],
    ["Pad", "West", 5],
    ["Box", "East", 10],
  ];
  const run = (formula, extra = {}) =>
    report([{ name: "Orders" }], [rows], {
      source: "Orders",
      ref: "A1:C7",
      group: 0,
      measures: "Total = SUM(Orders[Sales])\nResult = " + formula,
      ...extra,
    })
      .slice(1)
      .map((r) => r.slice(2).filter((_, i) => i % 2 === 0));
  const east = { filter: 1, match: '"east"' },
    ink = { filter: 0, match: '"ink"' };
  const checks = [
    ["CALCULATE([Total],TOPN(1,ALL([Product]),[Total]))", Array(5).fill(60)],
    ["CALCULATE([Total],FILTER(ALL([Product]),[Total]>20))", Array(5).fill(60)],
    ["CALCULATE([Total],TOPN(0,ALL([Product]),[Total]))", Array(5).fill(null)],
    ["RANKX(ALL(Orders[Product]),[Total])", [1, 1, 3, 4, 1]],
    ["RANKX(ALL([Product]),[Total],,DESC,DENSE)", [1, 1, 2, 3, 1]],
    ["RANKX(ALL([Product]),[Total],,ASC)", [3, 3, 2, 1, 5]],
    ["RANKX(ALL([Product]),[Total],21,,DENSE)", [2, 2, 2, 2, 2]],
    [
      "IF(ISINSCOPE([Product]),RANKX(ALLSELECTED([Product]),[Total]),BLANK())",
      [3, 1, 2, 3, null],
      east,
    ],
    ["COUNTROWS(ALLSELECTED([Product]))", [1, 1], ink],
    ["COUNTROWS(ALL([Product]))", [4, 4], ink],
    [
      "CALCULATE([Total],REMOVEFILTERS(Orders[Product]))",
      [65, 65, 65, 65, 65],
      east,
    ],
    ["CALCULATE([Total],ALLSELECTED(Orders[Product]))", [30, 30], ink],
    ["SUMX(TOPN(1, ALL([Product]),[Total]),[Total])", [60, 60, 60, 60, 60]],
    [
      'CONCATENATEX(TOPN(1,ALL([Product]),[Total]),[Product],", ",[Product],ASC)',
      Array(5).fill("Ink, Pen"),
    ],
    ["COUNTROWS(ALLSELECTED(Orders))", Array(5).fill(4), east],
    ["RANKX(VALUES([Product]),[Total],[Total],DESC,SKIP)", Array(5).fill(1)],
    [
      "CALCULATE([Total],ALL([Product]))",
      [
        [65, 25, 90],
        [65, null, 90],
        [65, 25, 90],
        [65, null, 90],
        [65, 25, 90],
      ],
      { split: 1 },
    ],
    [
      "IF(ISINSCOPE([Product]),RANKX(ALLSELECTED([Product]),[Total],,DESC,DENSE),BLANK())",
      [
        [3, 1, 1],
        [1, null, 1],
        [2, 2, 2],
        [3, null, 3],
        [null, null, null],
      ],
      { split: 1 },
    ],
    [
      "ISINSCOPE([Region])",
      [
        [true, true, false],
        [true, null, false],
        [true, true, false],
        [true, null, false],
        [true, true, false],
      ],
      { split: 1, filter: 1, match: undefined },
    ],
  ];
  const failed = [];
  for (const [formula, want, cfg] of checks) {
    try {
      const actual = run(formula, cfg);
      assert.deepEqual(cfg?.split === 1 ? actual : actual.flat(), want);
    } catch (e) {
      failed.push([formula, e.message.slice(0, 150)]);
    }
  }
  console.log(
    "DAX ranking checks",
    checks.length - failed.length,
    "of",
    checks.length,
  );
  assert.deepEqual(failed, []);
} finally {
  await server.close();
}
