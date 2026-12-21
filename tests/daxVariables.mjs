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
  const periods = [
    ["Area", "Buyer", "Period", "Net"],
    ["West", "Alex", 1, 60],
    ["West", "Sam", 1, 70],
    ["West", "alex", 2, 120],
    ["West", "Lin", 2, 50],
    ["West", "Alex", 2, 120],
    ["East", "Lin", 1, 80],
    ["East", "Pat", 2, 90],
  ];
  const compare = (measures, cfg = {}) =>
    report([{ name: "Sales" }], [periods], {
      source: "Sales",
      ref: "A1:D8",
      group: 0,
      measures,
      ...cfg,
    });
  const earlier = "CALCULATETABLE(VALUES([Buyer]),FILTER(Sales,[Period]=1))";
  const now = "CALCULATETABLE(VALUES([Buyer]),FILTER(Sales,[Period]=2))";
  const vars =
    "VAR oldList = " + earlier + " VAR newList = " + now + " RETURN ";
  const summary = compare(`Repeat = ${vars}COUNTROWS(INTERSECT(newList,oldList))
New = ${vars}COUNTROWS(EXCEPT(newList,oldList))
Lost = ${vars}COUNTROWS(EXCEPT(oldList,newList))
Both = ${vars}COUNTROWS(UNION(newList,oldList))
Unique = ${vars}COUNTROWS(DISTINCT(UNION(newList,oldList)))
Revenue = ${vars}CALCULATE(SUM([Net]),FILTER(Sales,[Period]=2),oldList)
Repeat names = ${vars}CONCATENATEX(INTERSECT(oldList,newList),[Buyer],", ",[Buyer],ASC)
Has Alex = ${vars}CONTAINSROW(oldList,"aLex")
Matching = ${vars}SUMX(FILTER(Sales,CONTAINSROW(oldList,[Buyer]) && [Period]=2),[Net])`);
  assert.deepEqual(summary.slice(1), [
    ["West", 1, 1, 1, 4, 3, 240, "Alex", true, 240],
    ["East", 0, 1, 1, 2, 2, null, null, false, null],
    ["Grand total", 2, 1, 1, 6, 4, 290, "Alex, Lin", true, 290],
  ]);
  assert.deepEqual(
    compare(`All rows = COUNTROWS(UNION(Sales,Sales,Sales))
Distinct rows = COUNTROWS(DISTINCT(Sales))
Kept = COUNTROWS(INTERSECT(Sales,DISTINCT(Sales)))
Reverse = COUNTROWS(INTERSECT(DISTINCT(Sales),Sales))
Removed = COUNTROWS(EXCEPT(Sales,FILTER(Sales,[Net]=120)))
Contains = CONTAINSROW(Sales,"West","Alex",2,120)
Strict = CONTAINSROW(Sales,"West","Alex","2",120)
No rows = COUNTROWS(EXCEPT(TOPN(0,VALUES([Buyer]),[Buyer]),VALUES([Buyer])))`).at(
      -1,
    ),
    ["Grand total", 21, 6, 7, 6, 5, true, false, 0],
  );
  assert.equal(
    compare("V = " + vars + "COUNTROWS(INTERSECT(newList,oldList))", {
      filter: 0,
      match: '"west"',
    }).at(-1)[1],
    1,
  );
  assert.equal(
    compare("V = " + vars + "COUNTROWS(EXCEPT(newList,oldList))", { split: 2 })
      .at(-1)
      .at(-1),
    1,
  );
  assert.throws(
    () => model("V = INTERSECT(VALUES([Buyer]),VALUES([Net]))"),
    /same projected/,
  );
  assert.throws(() => model("V = EXCEPT(Sales,Sales,Sales)"), /two tables/);
  assert.throws(() => model("V = UNION(Sales)"), /two tables/);
  assert.throws(() => model("V = CONTAINSROW(Sales,1)"), /scalar/);
  assert.throws(() => model("V = CALCULATETABLE(1,Sales)"), /table expression/);
  assert.throws(
    () =>
      model(
        "V = VAR x = UNION(Sales,Sales) VAR y = UNION(x,x,x,x,x,x,x,x,x,x) VAR z = UNION(y,y,y,y,y,y,y,y,y,y) VAR a = UNION(z,z,z,z,z,z,z,z,z,z) VAR b = UNION(a,a,a,a,a,a,a,a,a,a) VAR c = UNION(b,b,b,b,b,b,b,b,b,b) RETURN COUNTROWS(UNION(c,c,c,c))",
      ),
    /limit/,
  );
  console.log(
    "DAX set operations, buyer comparisons, duplicates and filter scope passed",
  );
  assert.equal(
    model("V = CALCULATE(SUM([Net]), UNION(Sales,Sales))").at(-1)[1],
    670,
  );
  assert.equal(model("V = SUMX(UNION(Sales,Sales),[Net])").at(-1)[1], 1340);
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
