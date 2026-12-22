import { createServer } from "vite";
import assert from "node:assert/strict";
const s = await createServer({
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
});
try {
  const { errorIntegral } = await s.ssrLoadModule("/src/precise.ts");
  assert.ok(
    Math.abs(errorIntegral(8, true) / 1.1224297172982928e-29 - 1) < 1e-14,
  );
  const { calculator, editedCells } = await s.ssrLoadModule("/src/engine.ts");
  const c = calculator();
  let sheet = {
    name: "Samples",
    cells: {
      A1: 3,
      B1: "=RANDARRAY(A1,2,-5,5,TRUE)",
      E1: "=SUM(B1#)",
      A2: "=ERFC.PRECISE(8)",
      A3: "=ERF.PRECISE(-1)",
      A4: '=ASC("ＡＢＣ　ガパヴ①㎜")',
      A5: "=DBCS(A4)",
      A6: '=JIS("ｶﾞｷﾞ")',
      A7: "=RANDARRAY()",
      A8: "=RANDARRAY(2,1,9,1)",
      A9: "=ERFC.PRECISE(-2)",
      A10: "=ERF.PRECISE(1E-20)",
      A11: "=RANDARRAY(9999999,2)",
      A12: "=ERFC.PRECISE(0)",
      A13: "=ERF.PRECISE(2)",
      A14: "=RANDARRAY(1,1,3,3,TRUE)",
      A16: '="1E-2"&1.2E+2',
      A15: "=RANDARRAY(1,1,1.2,1.5,TRUE)",
    },
  };
  let a = c.run([sheet])[0];
  function sample(n) {
    const values = a.slice(0, n).flatMap((r) => r.slice(1, 3));
    assert.equal(values.length, n * 2);
    assert.ok(values.every((v) => Number.isInteger(v) && v >= -5 && v <= 5));
    assert.equal(
      a[0][4],
      values.reduce((x, y) => x + y, 0),
    );
  }
  sample(3);
  assert.equal(a[15][0], "1E-2120");
  for (const [i, x] of [
    [2, 1.1224297172982928e-29],
    [3, -0.8427007929497149],
    [9, 1.9953222650189528],
    [10, 1.1283791670955126e-20],
    [12, 1],
    [13, 0.9953222650189527],
  ])
    assert.ok(Math.abs(a[i - 1][0] / x - 1) < 6e-11, String(a[i - 1][0]));
  assert.equal(a[3][0], "ABC ｶﾞﾊﾟｳﾞ①㎜");
  assert.equal(a[4][0], "ＡＢＣ　ガパヴ①㎜");
  assert.equal(a[5][0], "ガギ");
  assert.ok(a[6][0] >= 0 && a[6][0] < 1);
  assert.equal(a[7][0], "#VALUE!");
  assert.equal(a[10][0], "#VALUE!");
  assert.equal(a[13][0], 3);
  assert.equal(a[14][0], "#NUM!");
  function edit(k, v) {
    sheet = { ...sheet, cells: editedCells(sheet.cells, k, v) };
    a = c.run([sheet])[0];
  }
  const random = Math.random;
  try {
    Math.random = () => 0.25;
    edit("G1", 1);
    assert.equal(a[6][0], 0.25);
    sample(3);
    Math.random = () => 0.75;
    edit("G1", 2);
    assert.equal(a[6][0], 0.75);
    sample(3);
  } finally {
    Math.random = random;
  }
  edit("A1", 2);
  sample(2);
  assert.equal(a[2][2], undefined);
  edit("C4", "keep");
  edit("A1", 4);
  assert.equal(a[0][1], "#SPILL!");
  assert.equal(a[3][2], "keep");
  edit("C4", "");
  sample(4);
  c.dispose();
  console.log(
    "RANDARRAY spill totals, resize and blocking, precise tails and kana width conversions passed",
  );
} finally {
  await s.close();
}
