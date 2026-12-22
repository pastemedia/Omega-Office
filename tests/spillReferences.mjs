import { createServer } from "vite";
import assert from "node:assert/strict";
const server = await createServer({
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  appType: "custom",
});
try {
  const { calculator, editedCells } =
    await server.ssrLoadModule("/src/engine.ts");
  const { spillSyntax } = await server.ssrLoadModule("/src/spillReferences.ts");
  const formula = `SUM('Job''s list'!$B$1#,B2#,Other!C$3#)&"A1#"&"A""B3#"`;
  const stored = `SUM(_xlfn.ANCHORARRAY('Job''s list'!$B$1),_xlfn.ANCHORARRAY(B2),_xlfn.ANCHORARRAY(Other!C$3))&"A1#"&"A""B3#"`;
  assert.equal(spillSyntax(formula, true), stored);
  assert.equal(spillSyntax(stored, false), formula);
  for (const literal of [
    '"B1#"',
    '"Job""A1#"',
    '"_xlfn.ANCHORARRAY(A1)"',
    "Table1[A1#]",
    "SUM(#REF!)",
  ]) {
    assert.equal(spillSyntax(literal, true), literal);
    assert.equal(spillSyntax(literal, false), literal);
  }
  const c = calculator();
  let s = {
    name: "Job's list",
    cells: {
      A1: 3,
      B1: "=SEQUENCE(A1,2)",
      E1: "=SUM(B1#)",
      F1: "=ROWS(B1#)",
      G1: "=B1#",
      J1: "=SUM(G1#)",
      K1: "=SUM(A1#)",
      L1: '="B1#"',
      M1: "=COUNTA(B1#)",
      N1: "=SUM(B1#*2)",
      O1: "=TRANSPOSE(B1#)",
      A10: "=SEQUENCE(A1)",
      B10: "=SUM(A10#)",
      C10: "=A10#*3",
    },
  };
  const t = {
    name: "Totals",
    cells: {
      A1: "=SUM('Job''s list'!$B$1#)",
      A2: "=IFERROR(SUM('Job''s list'!A1#),0)",
    },
  };
  function edit(k, v) {
    s = { ...s, cells: editedCells(s.cells, k, v) };
    return c.run([s, t]);
  }
  for (const n of [3, 1, 4, 2]) {
    const [r, u] = edit("A1", n);
    const sum = n * (2 * n + 1);
    assert.deepEqual(Array.from(r[0].slice(4, 14)), [
      sum,
      n,
      1,
      2,
      undefined,
      sum,
      "#REF!",
      "B1#",
      2 * n,
      2 * sum,
    ]);
    assert.equal(r[9][1], (n * (n + 1)) / 2);
    assert.equal(r[8 + n][2], 3 * n);
    assert.equal(u[0][0], sum);
    assert.equal(u[1][0], 0);
    assert.equal(c.arrays()[0].G1, "G1:H" + n);
  }
  assert.equal(edit("C3", "keep")[0][2][2], "keep");
  const blocked = edit("A1", 3)[0];
  assert.equal(blocked[0][1], "#SPILL!");
  assert.equal(blocked[0][4], "#REF!");
  assert.equal(blocked[2][2], "keep");
  assert.equal(edit("C3", "")[0][0][4], 21);
  assert.equal(edit("B1", 42)[0][0][4], "#REF!");
  assert.equal(edit("B1", "=SEQUENCE(A1,2)")[0][0][4], 21);
  assert.equal(edit("E1", "=MAX(B1#)")[0][0][4], 6);
  assert.equal(edit("E1", 44)[0][0][4], 44);
  assert.equal(edit("G1", "")[0][0][9], "#REF!");
  assert.equal(edit("B1", "=SEQUENCE(A1)")[0][0][5], 3);
  c.dispose();
  console.log(
    "Spill references, cross-sheet totals, chained arrays, blocked recovery and literal preservation passed",
  );
} finally {
  await server.close();
}
