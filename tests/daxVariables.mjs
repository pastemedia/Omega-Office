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
  const direct = model(`Total = SUM(Sales[Net])
East = CALCULATE([Total], Sales[Area] = "east")
Within = CALCULATE([Total], KEEPFILTERS(Sales[Area] = "EAST"))
Big = CALCULATE([Total], [Net] >= 100, [Buyer] <> "Pat")
Orders = COUNTROWS(CALCULATETABLE(Sales, Sales[Buyer] IN {"alex","PAT"}))
Repeat = VAR names = {"Sam","Lin"} RETURN CALCULATE([Total], [Buyer] IN names)
Cross = CALCULATE([Total], 'Sales'[Area] = "West" || [Net] >= 200)
Bound = VAR floor = 60 RETURN CALCULATE([Total], [Net] >= floor && [Net] < 200)`);
  assert.deepEqual(direct.slice(1), [
    ["West", 150, 520, null, 120, 2, null, 610, 120],
    ["East", 520, 520, 520, 230, 1, 290, 610, 60],
    ["Grand total", 670, 520, 520, 350, 3, 290, 610, 180],
  ]);
  const restricted = model(
    `Total = SUM([Net])
Alternate = CALCULATE([Total], [Area] IN {"West","Missing"})
Retain = CALCULATE([Total], KEEPFILTERS([Area] IN {"West"}))`,
    { filter: 0, match: '"east"' },
  );
  assert.deepEqual(restricted.slice(1), [
    ["East", 520, 150, null],
    ["Grand total", 520, 150, null],
  ]);
  const matrixFilter = model(
    'West = CALCULATE(SUM([Net]), Sales[Area]="West")',
    { group: 1, split: 0 },
  );
  assert.deepEqual(matrixFilter.at(-1), ["Grand total", 150, 150, 150]);
  assert.deepEqual(matrixFilter[1], ["Alex", 150, null, 150]);
  assert.equal(
    model("N = COUNTROWS(FILTER(Sales, [Net] IN {30,120}))").at(-1)[1],
    2,
  );
  assert.equal(
    model(
      "N = VAR buyers = VALUES([Buyer]) RETURN COUNTROWS(FILTER(Sales, [Buyer] IN buyers))",
    ).at(-1)[1],
    5,
  );
  assert.throws(() => model("N = CALCULATE(SUM([Net]), 1=1)"), /source column/);
  assert.throws(
    () => model("N = CALCULATE(SUM([Net]), [Area] IN 12)"),
    /value list/,
  );
  assert.throws(
    () => model("N = CALCULATE(SUM([Net]), [Area] IN {1,2)"),
    /Expected }/,
  );
  console.log(
    "DAX Boolean filters, KEEPFILTERS, IN sets, variables, matrix axes and selection replacement passed",
  );
  const nestedFilters = model(`Total = SUM([Net])
Largest = CALCULATE([Total], [Net]=MAX([Net]))
West = CALCULATE(CALCULATE([Total],[Area]="West"),[Area]="East")
Same = CALCULATE(CALCULATE([Total],KEEPFILTERS([Area]="West")),[Area]="East")
Large West = CALCULATE(CALCULATE([Total],[Area]="West"),[Net]>100,[Area]="East")
Over mean = CALCULATE([Total],[Net]>AVERAGE([Net]))`);
  assert.deepEqual(nestedFilters.slice(1), [
    ["West", 150, 120, 150, null, 120, 120],
    ["East", 520, 460, 150, null, 120, 460],
    ["Grand total", 670, 460, 150, null, 120, 460],
  ]);
  const scalar = (expr) => model("Result = " + expr).at(-1)[1];
  for (const [expr, expected] of [
    ["DATE(2024,2,29)", 45351],
    ['DATEVALUE("2024-02-29 14:30")', 45351],
    ["DATE(24,14,1)", 45689],
    ["TIME(25,30,0)", 1.5 / 24],
    ['TIMEVALUE("9:30 PM")', 21.5 / 24],
    ['HOUR("2025-05-15 23:59:08")', 23],
    ["MINUTE(TIME(8,9,10))", 9],
    ["SECOND(TIME(8,9,10))", 10],
    ["YEAR(DATE(2024,12,32))", 2025],
    ["MONTH(EDATE(DATE(2024,1,31),-1))", 12],
    ['QUARTER("2024-10-01")', 4],
    ["DAY(EDATE(DATE(2024,1,31),1))", 29],
    ["DAY(EOMONTH(DATE(2024,3,1),-1))", 29],
    ['DATEDIFF("2024-02-28","2024-03-01",DAY)', 2],
    ['DATEDIFF("2024-03-01","2024-02-28",DAY)', -2],
    ['DATEDIFF("2024-12-31 23:59:59","2025-01-01",SECOND)', 1],
    ['DATEDIFF("23:59:59","23:58:00",MINUTE)', -1],
    ['DATEDIFF("01:50","02:01",HOUR)', 1],
    ['DATEDIFF("2024-12-31","2025-01-01",YEAR)', 1],
    ['DATEDIFF("2024-12-31","2025-01-01",QUARTER)', 1],
    ['DATEDIFF("2024-03-31","2024-04-01",MONTH)', 1],
    ['DATEDIFF("2024-01-06","2024-01-07",WEEK)', 1],
    ['WEEKDAY("2024-01-01",3)', 0],
    ['WEEKNUM("2021-01-01",21)', 53],
    ['WEEKNUM("2018-12-31",21)', 1],
    ['WEEKNUM("2023-01-02",2)', 2],
    ['NETWORKDAYS("2024-01-01","2024-01-07")', 5],
    ['NETWORKDAYS("2024-01-06","2024-01-07",7)', 1],
    ['NETWORKDAYS("2024-01-07","2024-01-01",11)', -6],
    ["NETWORKDAYS(BLANK(),BLANK())", null],
  ])
    assert.equal(scalar(expr), expected, expr);
  const calendarRows = [
    ["Team", "Holiday", "Units"],
    ["West", "2024-01-01", 25],
    ["West", "2024-01-01", 20],
    ["West", "2024-01-06", 12],
    ["East", "2024-01-03", 10],
    ["East", "2024-01-05", 15],
  ];
  const schedule = report([{ name: "Jobs" }], [calendarRows], {
    source: "Jobs",
    ref: "A1:C6",
    group: 0,
    measures: `Available = NETWORKDAYS(DATE(2024,1,1),DATE(2024,1,7),1,VALUES([Holiday]))
Weekdays = SUMX(FILTER(Jobs,WEEKDAY([Holiday],2)<=5),[Units])
First quarter = CALCULATE(SUM([Units]),FILTER(Jobs,QUARTER([Holiday])=1))`,
  });
  assert.deepEqual(schedule.slice(1), [
    ["West", 4, 45, 57],
    ["East", 3, 25, 25],
    ["Grand total", 2, 70, 82],
  ]);
  for (const expr of [
    "DATE(2025,-1,1)",
    'MONTH("2023-02-29")',
    "NETWORKDAYS(45000,45100,8)",
    "DATEDIFF(45000,45001,CENTURY)",
    "TIME(0,-3,0)",
    "WEEKNUM(45000,7)",
  ])
    assert.throws(() => scalar(expr));
  console.log(
    "DAX calendar, interval boundaries, holiday filters and working days passed",
  );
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
