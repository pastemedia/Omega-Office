import { createServer } from "vite";
import assert from "node:assert/strict";
const server = await createServer({
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  appType: "custom",
});
try {
  const { report } = await server.ssrLoadModule("/src/daxReport.ts");
  const orders = [
    ["Product", "Region", "Stage", "Sales"],
    ["Cards", "East", "Paid", 100],
    ["Cards", "West", "Paid", 200],
    ["Books", "East", "Paid", 50],
    ["Books", "West", "Paid", 150],
    ["Cards", "East", "Open", 25],
    ["Books", "West", "Open", 75],
  ];
  const cfg = {
    source: "Orders",
    ref: "A1:D7",
    group: 0,
    split: 1,
    filter: 2,
    match: '"paid"',
  };
  const check = (formula, want, extra = {}) => {
    const rows = report([{ name: "Orders" }], [orders], {
      ...cfg,
      ...extra,
      measures: "Net = SUM([Sales])\nTest = " + formula,
    });
    assert.deepEqual(
      rows.slice(1).map((r) => r.filter((_, i) => i > 0 && i % 2 === 0)),
      want,
      formula,
    );
  };
  const every = (v) => Array.from({ length: 3 }, () => [v, v, v]);
  const products = [
    [325, 325, 325],
    [275, 275, 275],
    [600, 600, 600],
  ];
  const regions = Array.from({ length: 3 }, () => [175, 425, 600]);
  check("CALCULATE([Net],ALLEXCEPT(Orders,Orders[Product]))", products);
  check("CALCULATE([Net],ALLEXCEPT(Orders,[Region]))", regions);
  check(
    "CALCULATE([Net],ALLEXCEPT(Orders,[Stage],[Region]))",
    Array.from({ length: 3 }, () => [150, 350, 500]),
  );
  check("CALCULATE([Net],REMOVEFILTERS([Region],[Stage]))", products);
  check(
    "CALCULATE([Net],REMOVEFILTERS([Region]),REMOVEFILTERS([Stage]))",
    products,
  );
  check("CALCULATE([Net],ALL([Product],[Stage]))", regions);
  check("CALCULATE([Net],REMOVEFILTERS())", every(600));
  check("CALCULATE([Net],ALLSELECTED())", every(500));
  check("CALCULATE([Net],ALLSELECTED([Region],[Product]))", every(500));
  check("COUNTROWS(CALCULATETABLE(Orders,REMOVEFILTERS()))", every(6));
  check('CALCULATE([Net], REMOVEFILTERS(), [Stage]="Open")', every(100));
  check(
    'CALCULATE(CALCULATE([Net], ALLEXCEPT(Orders,[Stage])),[Stage]="Open")',
    every(100),
  );
  check(
    "CALCULATE(CALCULATE([Net], REMOVEFILTERS([Product])),ALLSELECTED())",
    every(500),
  );
  check(
    "CALCULATE(CALCULATE([Net], ALLSELECTED()), REMOVEFILTERS())",
    every(500),
  );
  check("ISFILTERED([Sales])", every(false));
  check("ISCROSSFILTERED([Sales])", every(true));
  check("ISFILTERED([Product])", [
    every(true)[0],
    every(true)[0],
    every(false)[0],
  ]);
  check("CALCULATE(ISFILTERED([Stage]),REMOVEFILTERS())", every(false));
  check("CALCULATE(ISCROSSFILTERED(Orders),REMOVEFILTERS())", every(false));
  check(
    'CALCULATE(ISFILTERED(Orders),REMOVEFILTERS(),[Stage]="Paid")',
    every(true),
  );
  check("CALCULATE(ISFILTERED(Orders),ALLSELECTED())", every(true));
  check(
    "CALCULATE(ISFILTERED([Product]),ALLSELECTED())",
    [
      [true, true, true],
      [true, true, true],
    ],
    { filter: 0, match: '"cards"' },
  );
  check(
    "CALCULATE([Net],ALLSELECTED())",
    [
      [325, 325, 325],
      [325, 325, 325],
    ],
    { filter: 0, match: '"cards"' },
  );
  check("CALCULATE([Net],REMOVEFILTERS())+ [Net]", [
    [700, 800, 900],
    [650, 750, 800],
    [750, 950, 1100],
  ]);
  for (const expr of [
    "ALLEXCEPT(Orders)",
    "ALLEXCEPT([Product],[Region])",
    "ALLEXCEPT(Orders,[Net])",
    "REMOVEFILTERS([Region], Orders)",
    "ALLSELECTED(42)",
    "ALL([Unknown])",
  ])
    assert.throws(
      () => check("CALCULATE([Net]," + expr + ")", []),
      /ALLEXCEPT|source columns|Unknown column/,
    );
  check(
    "CALCULATE(ISINSCOPE([Product]),REMOVEFILTERS([Product]))",
    every(false),
  );
  const linked = report(
    [{ name: "Orders" }, { name: "Catalog" }, { name: "Locations" }],
    [
      orders,
      [
        ["Code", "Type"],
        ["Cards", "Stationery"],
        ["Books", "Binding"],
      ],
      [
        ["Code", "Zone"],
        ["East", "Coast"],
        ["West", "Hills"],
      ],
    ],
    {
      ...cfg,
      related: "Catalog",
      relatedRef: "A1:B3",
      many: 0,
      one: 0,
      group: 1,
      secondary: "Locations",
      secondaryRef: "A1:B3",
      many2: 1,
      one2: 0,
      split: 101,
      match: undefined,
      measures: `Amount = SUM([Sales])
 Direct = ISFILTERED(Orders)
 Indirect = ISCROSSFILTERED(Orders)
 Keep region = CALCULATE([Amount],ALLEXCEPT(Orders,[Region]))
 Keep axes = CALCULATE([Amount],REMOVEFILTERS([Product]))
 All rows = CALCULATE([Amount], REMOVEFILTERS())`,
    },
  );
  assert.deepEqual(linked[1].slice(1, 7), [125, false, true, 600, 125, 600]);
  assert.deepEqual(linked.at(-1).slice(-6), [600, false, false, 600, 600, 600]);
  console.log(
    "DAX ALLEXCEPT, scoped and global filter removal, nested comparisons, selection and direct versus cross filtering passed",
  );
} finally {
  await server.close();
}
