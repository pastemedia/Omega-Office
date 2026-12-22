import { createServer } from "vite";
import assert from "node:assert/strict";
const server = await createServer({
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  appType: "custom",
});
try {
  const { report } = await server.ssrLoadModule("/src/daxReport.ts");
  const inputs = [
    { name: "Sales" },
    { name: "Team's list" },
    { name: "Rates" },
  ];
  const rows = [
    [
      ["Client", "Stage", "Price", "ID"],
      ["Sky", "open", 20, 1],
      ["Sky", "paid", 30, 2],
      ["Oak", "open", 40, 1],
      ["Oak", "open", 40, 2],
      ["Sun", "paid", null, 3],
    ],
    [
      ["Key", "Region"],
      ["Sky", "East"],
      ["Oak", "North"],
      ["Sun", "South"],
    ],
    [
      ["ID", "Rate"],
      [1, 3],
      [2, 7],
      [3, 4],
    ],
  ];
  const run = (expr, extra = {}) =>
    report(inputs, rows, {
      source: "Sales",
      ref: "A1:D6",
      group: 0,
      measures: "Result = " + expr,
      ...extra,
    })
      .slice(1)
      .map((r) => r[1]);
  const linked = {
    related: "Team's list",
    relatedRef: "A1:B4",
    many: 0,
    one: 0,
    group: 1,
    secondary: "Rates",
    secondaryRef: "A1:B4",
    many2: 3,
    one2: 0,
  };
  const every = (x) => [x, x, x, x];
  const checks = [
    ['LOOKUPVALUE([Price],[Client],"oAk")', every(40)],
    ['LOOKUPVALUE([Price],[Client],"Sky",0)', every(0)],
    ['LOOKUPVALUE([Price],[Client],"Sky",[Stage],"Paid")', every(30)],
    ['LOOKUPVALUE([Price],[Client],"Sun",9)', every(null)],
    ['LOOKUPVALUE([Price],[Client],"Fog")', every(null)],
    ['LOOKUPVALUE([Price],[Client],"Fog",9)', every(9)],
    ['LOOKUPVALUE([Price],[ID],"1",999)', every(999)],
    [
      'LOOKUPVALUE([Price],[Client],SELECTEDVALUE([Client]),[Stage],"open",0)',
      [20, 40, 0, 0],
    ],
    [
      "SUMX(Sales,LOOKUPVALUE(Rates[Rate],Rates[ID],[ID]))",
      [10, 10, 4, 24],
      linked,
    ],
    [
      "LOOKUPVALUE('Team''s list'[Region],'Team''s list'[Key],SELECTEDVALUE([Client]),\"Total\")",
      ["East", "North", "South", "Total"],
      linked,
    ],
    ['CONTAINS(Sales,[Stage],"paid",[Price],20)', every(false)],
    ['CONTAINS(Sales,[Stage],"paid",[Price],30)', [true, false, false, true]],
    ['CONTAINS(VALUES([Stage]),[Stage],"open")', [true, true, false, true]],
    ["CONTAINS(FILTER(Sales,[Price]>20),[ID],2)", [true, true, false, true]],
    ["CONTAINS(ALL(Sales),[Price],BLANK())", every(true)],
    ["CONTAINS(Sales,[Price],0)", every(false)],
    [
      'LOOKUPVALUE([Price],[Stage],"paid",[Client],"Sky")',
      [30, 30, 30],
      { filter: 1, match: '"open"' },
    ],
    [
      'VAR chosen = "oak" RETURN LOOKUPVALUE([Price],[Client],chosen)',
      every(40),
    ],
  ];
  for (const [expr, want, extra] of checks)
    assert.deepEqual(run(expr, extra), want, expr);
  for (const [expr, pattern] of [
    ['LOOKUPVALUE([Price],[Client],"Sky")', /different results/],
    ["LOOKUPVALUE([Price],Rates[ID],2)", /same table/],
    ["LOOKUPVALUE([Price],[Missing],2)", /Unknown lookup/],
    ["LOOKUPVALUE([Price],[ID],Sales)", /scalar/],
    ['CONTAINS(VALUES([Stage]),[Client],"Sky")', /projected/],
    ["CONTAINS(Sales,[Client])", /pairs/],
  ])
    assert.throws(() => run(expr, linked), pattern);
  const n = 10000;
  const series = [
    ["Group", "ID", "Amount"],
    ...Array.from({ length: n }, (_, i) => ["Only", i, i + 1]),
  ];
  const large = report(inputs.slice(0, 1), [series], {
    source: "Sales",
    ref: "A1:C" + (n + 1),
    group: 0,
    measures: "Total = SUMX(Sales,LOOKUPVALUE([Amount],[ID],[ID]))",
  });
  assert.equal(large[2][1], (n * (n + 1)) / 2);
  console.log(
    "DAX LOOKUPVALUE and CONTAINS passed 24 cases and 10,000-row indexed lookup",
  );
} finally {
  await server.close();
}
