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
    ["Area", "Buyer", "Net"],
    ["West", "Alex", 120],
    ["East", "Sam", 60],
    ["West", "alex", 30],
    ["East", "Lin", 230],
    ["East", "Pat", 230],
  ];
  const model = (measures, cfg = {}) =>
    report([{ name: "Sales" }], [rows], {
      source: "Sales",
      ref: "A1:C6",
      group: 0,
      measures,
      ...cfg,
    });
  const blankRows = [[...rows, ["West", null, 50]]];
  const blanks = report([{ name: "Sales" }], blankRows, {
    source: "Sales",
    ref: "A1:C7",
    group: 0,
    measures: `List =
    VAR names = VALUES([Buyer])
    RETURN
      CONCATENATEX(names, COALESCE([Buyer],"(missing)"),
         ", ", [Buyer], ASC)
    Groups = COUNTROWS(DISTINCT([Buyer]))`,
  });
  assert.deepEqual(blanks[1], ["West", "(missing), Alex", 2]);
  assert.equal(model('V = VAR msg = "RETURN"\nRETURN msg').at(-1)[1], "RETURN");
  const list = model(`Revenue = SUM([Net])
Customers = VAR people = VALUES(Sales[Buyer])
RETURN CONCATENATEX(people, Sales[Buyer], ", ", [Revenue], DESC, Sales[Buyer], ASC)
Average = VAR people = DISTINCT([Buyer]) VAR n = COUNTROWS(people) RETURN DIVIDE(SUMX(people,[Revenue]),n)
Over limit = VAR amount = 100 RETURN SUMX(FILTER(Sales,[Net]>amount), VAR tax = [Net]*0.1 RETURN [Net]-tax)
One = HASONEVALUE(Sales[Buyer])
Fixed = VAR subtotal = [Revenue] RETURN CALCULATE(subtotal, ALL(Sales))
All = CALCULATE([Revenue], ALL(Sales))
Only Alex = CALCULATE([Revenue], FILTER(VALUES([Buyer]),[Buyer]="Alex"))
Caption = SELECTEDVALUE([Area],"All areas")
Last = CONCATENATEX(TOPN(1,Sales,[Net]),[Buyer],"/",[Buyer],DESC)`);
  assert.deepEqual(list.slice(1), [
    ["West", 150, "Alex", 150, 108, true, 150, 670, 150, "West", "Alex"],
    [
      "East",
      520,
      "Lin, Pat, Sam",
      520 / 3,
      414,
      false,
      520,
      670,
      null,
      "East",
      "Pat/Lin",
    ],
    [
      "Grand total",
      670,
      "Lin, Pat, Alex, Sam",
      670 / 4,
      522,
      false,
      670,
      670,
      150,
      "All areas",
      "Pat/Lin",
    ],
  ]);
  assert.deepEqual(
    model("V = VAR x = 5 RETURN SUMX(Sales, VAR y = [Net]+x RETURN y)", {
      split: 1,
    }).at(-1),
    ["Grand total", 160, 65, 235, 235, 695],
  );
  assert.equal(
    model("V = VAR people = DISTINCT([Buyer]) RETURN COUNTROWS(people)", {
      filter: 0,
      match: '"west"',
    }).at(-1)[1],
    1,
  );
  assert.equal(model("V = VAR a = 1 RETURN IF(TRUE(),a,1/0)").at(-1)[1], 1);
  assert.equal(
    model('V = VAR a = "VAR x RETURN" RETURN a').at(-1)[1],
    "VAR x RETURN",
  );
  assert.equal(
    model("V = VAR x = 1 RETURN (VAR x = 2 RETURN x)+x").at(-1)[1],
    3,
  );
  assert.throws(
    () => model("V = VAR x = 1 VAR X = 2 RETURN X"),
    /Duplicate variable/,
  );
  assert.throws(() => model("V = VAR x = 1"), /Expected RETURN/);
  assert.throws(() => model("V = VAR Sales = 1 RETURN Sales"), /conflicts/);
  assert.throws(() => model("V = VALUES([Buyer])"), /scalar/);
  assert.throws(() => model("V = SUMX(VALUES([Buyer]),[Net])"), /projected/);
  assert.throws(
    () => model('V = CONCATENATEX(Sales, [Area], ", ", [Net], 2)'),
    /ASC or DESC/,
  );
  console.log(
    "DAX variables, distinct groups, ordered labels, filter scope and invalid expressions passed",
  );
} finally {
  await server.close();
}
