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
  const { expandTrim } = await server.ssrLoadModule("/src/spillReferences.ts");
  assert.equal(
    expandTrim("=\"A1.:.C3\"&SUM('Data 1'!$A$1.:$C$3)"),
    "=\"A1.:.C3\"&SUM(TRIMRANGE('Data 1'!$A$1:$C$3,1,1))",
  );
  for (const [expr, ref] of [
    ["TRIMRANGE(A1:E5)", "G1:I3"],
    ["A1.:E5", "G1:J4"],
    ["A1:.E5", "G1:J4"],
    ["A1.:.E5", "G1:I3"],
    ["A.:.E", "G1:I3"],
    ["TRIMRANGE(A1:E5,0,3)", "G1:I5"],
    ["TRIMRANGE(A1:E5,3,0)", "G1:K3"],
    ["TRIMRANGE(A1:E5,,2)", "G1:J3"],
  ]) {
    const c = calculator();
    const s = {
      name: "Input",
      cells: { B2: 0, C3: 15, D4: false, G1: "=" + expr, L1: "=SUM(G1#)" },
    };
    const d = c.run([s])[0];
    assert.equal(c.arrays()[0].G1, ref, expr + JSON.stringify(d[0]));
    assert.equal(d[0][11], 15);
    c.dispose();
  }
  const edge = calculator();
  const [, result] = edge.run([
    { name: "Job log", cells: { B2: 5, B4: 7 } },
    {
      name: "Report",
      cells: {
        A1: "='Job log'!$A$1.:.$C$6",
        B1: "=TRIMRANGE('Job log'!A1:C6,4)",
        C1: "=TRIMRANGE(E1:E5)",
        D1: "=TRIMRANGE('Job log'!A1:C6,0.5)",
        F1: '="A1.:.D5"',
      },
    },
  ]);
  assert.deepEqual(
    result.map((r) => r[0]),
    [5, 0, 7],
  );
  assert.deepEqual(result[0].slice(1, 4), ["#VALUE!", "#VALUE!", "#VALUE!"]);
  assert.equal(result[0][5], "A1.:.D5");
  edge.dispose();
  const c = calculator();
  let s = {
    name: "Raw",
    cells: {
      B2: 2,
      B4: 3,
      F1: "=A1.:.D8",
      K1: "=SUM(F1#)",
      K2: "=ROWS(TRIMRANGE(A1:D8))",
      K3: "=SUM(A1.:.D8)",
    },
  };
  const edit = (key, val) => {
    s = { ...s, cells: editedCells(s.cells, key, val) };
    return c.run([s])[0];
  };
  assert.equal(c.run([s])[0][0][10], 5);
  assert.equal(edit("B7", 6)[1][10], 6);
  assert.equal(edit("F3", "stop")[0][5], "#SPILL!");
  assert.equal(edit("F3", "")[0][10], 11);
  assert.equal(edit("B7", "")[0][10], 5);
  assert.equal(edit("B4", "")[0][10], 2);
  assert.equal(edit("B2", 17)[2][10], 17);
  c.dispose();
  console.log(
    "TRIMRANGE axes, shorthand, spill blockers, nested formulas and resizing passed",
  );
} finally {
  await server.close();
}
