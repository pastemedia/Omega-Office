import { createServer } from "vite";
import assert from "node:assert/strict";
const server = await createServer({
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  appType: "custom",
});
try {
  const { calculator } = await server.ssrLoadModule("/src/engine.ts");
  const { groupFormula } = await server.ssrLoadModule("/src/groupFormula.ts");
  const calc = (expr, extra = {}) => {
    const c = calculator();
    try {
      const rows = c.run([
        {
          name: "Orders",
          cells: {
            A1: "Paper",
            A2: "Ink",
            A3: "PAPER",
            A4: "Ink",
            B1: "West",
            B2: "East",
            B3: "East",
            B4: "West",
            C1: 2,
            C2: 4,
            C3: 6,
            C4: 8,
            F1: "=" + expr,
            ...extra,
          },
        },
      ])[0];
      return rows.map((r) => r.slice(5)).filter((r) => r.length);
    } finally {
      c.dispose();
    }
  };
  for (const [fn, expected] of Object.entries({
    SUM: 20,
    AVERAGE: 5,
    MEDIAN: 5,
    COUNT: 4,
    COUNTA: 4,
    MIN: 2,
    MAX: 8,
    PRODUCT: 384,
    "STDEV.S": Math.sqrt(20 / 3),
    "STDEV.P": Math.sqrt(5),
    "VAR.S": 20 / 3,
    "VAR.P": 5,
  })) {
    const values = calc("GROUPBY(A1:A4,C1:C4," + fn + ")");
    assert.ok(Math.abs(values[2][1] - expected) < 1e-9, fn);
  }
  assert.deepEqual(calc("GROUPBY(A1:A4,C1:C4,SUM,,0,-2,C1:C4>3)"), [
    ["Ink", 12],
    ["PAPER", 6],
  ]);
  assert.deepEqual(calc("GROUPBY(A1:A4,C1:C4,LAMBDA(n,AVERAGE(n)),0,-1)"), [
    ["Total", 5],
    ["Ink", 6],
    ["Paper", 4],
  ]);
  assert.deepEqual(calc("PIVOTBY(A1:A4,B1:B4,C1:C4,SUM,0,0,1,0,-1,C1:C4>2)"), [
    ["", "West", "East"],
    ["Ink", 8, 4],
    ["PAPER", "", 6],
  ]);
  assert.deepEqual(calc("GROUPBY(A1:A4,C1:D4,SUM,0,0)", { D1: 10, D4: 7 }), [
    ["Ink", 12, 7],
    ["Paper", 8, 10],
  ]);
  assert.deepEqual(calc("GROUPBY(A1:B4,C1:C4,SUM,0,0)"), [
    ["Ink", "East", 4],
    ["Ink", "West", 8],
    ["PAPER", "East", 6],
    ["Paper", "West", 2],
  ]);
  const more = { A5: "Ink", B5: "East", C5: 12 };
  assert.deepEqual(calc("GROUPBY(A1:B5,C1:C5,AVERAGE,0,2,-2)", more), [
    ["Ink", "West", 8],
    ["Ink", "East", 8],
    ["Ink", "Total", 8],
    ["Paper", "West", 2],
    ["PAPER", "East", 6],
    ["Paper", "Total", 4],
    ["Total", "", 6.4],
  ]);
  assert.deepEqual(
    calc("GROUPBY(A1:B5,C1:C5,AVERAGE,0,-2,1)", { ...more, C5: 18 }).slice(
      0,
      4,
    ),
    [
      ["Total", "", 7.6],
      ["Ink", "Total", 10],
      ["Ink", "East", 11],
      ["Ink", "West", 8],
    ],
  );
  assert.deepEqual(
    calc("PIVOTBY(A1:B4,A1:B4,C1:C4,SUM,0,2,1,-2,1)").map((row) =>
      row.slice(0, 6),
    ),
    [
      ["", "", "Total", "Ink", "Ink", "Ink"],
      ["", "", "", "Total", "East", "West"],
      ["Ink", "East", 4, 4, 4, ""],
      ["Ink", "West", 8, 8, "", 8],
      ["Ink", "Total", 12, 12, 4, 8],
      ["PAPER", "East", 6, "", "", ""],
      ["Paper", "West", 2, "", "", ""],
      ["Paper", "Total", 8, "", "", ""],
      ["Total", "", 20, 12, 4, 8],
    ],
  );
  assert.deepEqual(calc("GROUPBY(A1:B4,C1:C4,SUM,0,2,1,C1:C4>5)"), [
    ["Ink", "West", 8],
    ["Ink", "Total", 8],
    ["PAPER", "East", 6],
    ["PAPER", "Total", 6],
    ["Total", "", 14],
  ]);
  assert.equal(
    calc("GROUPBY(A1:B4,C1:C4,SUM,0,2)", { H7: 36 })[0][0],
    "#SPILL!",
  );
  for (const expr of [
    "PIVOTBY(A1:B4,B1:B4,C1:C4,SUM,0,2,1,2)",
    "GROUPBY(A1:B4,C1:C4,SUM,0,2,1,,1)",
    "GROUPBY(A1:A4,C1:C3,SUM)",
    "GROUPBY(A1:A4,C1:C4,SUM,0,2)",
    "PIVOTBY(A1:A4,B1:B3,C1:C4,SUM)",
    "GROUPBY(A1:A4,C1:C4,SUM,0,0,1,B1:B2)",
  ])
    assert.equal(calc(expr)[0][0], "#VALUE!", expr);
  assert.equal(calc("GROUPBY(A1:A4,C1:C4,SUM)", { G2: 123 })[0][0], "#SPILL!");
  const quoted = '="GROUPBY(A1:A4,C1:C4,SUM)"';
  assert.equal(groupFormula(quoted, "write"), quoted);
  assert.equal(
    groupFormula("=GROUPBY(A1:A4,C1:C4,LAMBDA(x,SUM(y)))", "read"),
    "=GROUPBY(A1:A4,C1:C4,LAMBDA(x,SUM(y)))",
  );
  console.log(
    "Twelve summary functions, multiple keys and values, filters, totals, blocked spill, invalid arguments and quoted text passed",
  );
} finally {
  await server.close();
}
