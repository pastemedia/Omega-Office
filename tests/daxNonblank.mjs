import { createServer } from "vite";
import assert from "node:assert/strict";
const server = await createServer({
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
});
try {
  const { report } = await server.ssrLoadModule("/src/daxReport.ts");
  const source = [
    ["Product", "Day", "Revenue", "Region"],
    ["A", 5, null, "East"],
    ["A", 3, 9, "East"],
    ["A", 1, null, "East"],
    ["A", 2, 0, "West"],
    ["A", 3, 4, "East"],
    ["B", 4, 3, "West"],
    ["B", 1, 6, "East"],
    ["C", 3, null, "East"],
  ];
  const run = (expr, opts = {}, rows = source) =>
    report([{ name: "Sales" }], [rows], {
      source: "Sales",
      ref: "A1:D" + rows.length,
      group: 0,
      measures: "Net = SUM([Revenue])\n" + expr,
      ...opts,
    }).slice(1);
  const measures = `Start = FIRSTNONBLANK([Day],[Net])
End = LASTNONBLANK(Sales[Day],[Net])
Opening = FIRSTNONBLANKVALUE([Day],SUM([Revenue]))
Closing = LASTNONBLANKVALUE([Day],[Net])
Filter = CALCULATE([Net], LASTNONBLANK([Day],[Net]))
Explicit = LASTNONBLANK([Day],CALCULATE(SUM([Revenue])))
Rows = COUNTROWS(FIRSTNONBLANK([Day],[Net]))
Outer = LASTNONBLANK([Day],SUM([Revenue]))`;
  assert.deepEqual(run(measures), [
    ["A", 13, 2, 3, 0, 13, 13, 3, 1, 5],
    ["B", 9, 1, 4, 6, 3, 3, 4, 1, 4],
    ["C", null, null, null, null, null, null, null, 0, null],
    ["Grand total", 22, 1, 4, 6, 3, 3, 4, 1, 5],
  ]);
  assert.deepEqual(
    run("Test = FIRSTNONBLANKVALUE([Day],[Net])", { split: 3 })[0],
    ["A", 13, 13, 0, 0, 13, 0],
  );
  assert.deepEqual(
    run("Test = LASTNONBLANKVALUE([Day],[Net])", {
      filter: 3,
      match: '"east"',
    }).at(-1),
    ["Grand total", 19, 13],
  );
  assert.equal(
    run(
      'Test = LASTNONBLANKVALUE([Day],CALCULATE([Net],[Region]="West"))',
    )[0][2],
    0,
  );
  assert.equal(run("Test = COALESCE(LASTNONBLANK([Day],[Net]),-1)")[2][2], -1);
  assert.equal(run("Test = LASTNONBLANKVALUE([Day],FALSE())")[0][2], false);
  assert.equal(
    run("Test = FIRSTNONBLANK([Day],VAR x = [Net] RETURN x)")[0][2],
    2,
  );
  assert.equal(run("Test = LASTNONBLANK([Day],[Net])+1")[0][2], 4);
  assert.equal(
    run("Test = FIRSTNONBLANKVALUE([Day],SELECTEDVALUE([Region]))")[0][2],
    "East",
  );
  assert.equal(run("Test = LASTNONBLANK([Product],[Net])").at(-1)[2], "B");
  assert.throws(() => run("Test = LASTNONBLANK([Day])"), /source column/);
  assert.throws(
    () => run("Test = FIRSTNONBLANKVALUE([Day],VALUES([Product]))"),
    /scalar/,
  );
  assert.throws(
    () =>
      run("Test = LASTNONBLANK([Day],[Net])", {}, [
        ...source,
        ["A", "no", 1, "East"],
      ]),
    /column type/,
  );
  console.log(
    "DAX FIRSTNONBLANK, LASTNONBLANK and VALUE variants passed duplicates, zero, blanks, filters, matrix, context and totals",
  );
} finally {
  await server.close();
}
