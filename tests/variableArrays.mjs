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
  const input = 'TEXTSPLIT(A1,",",";")';
  for (const [expr, rows, end] of [
    ["TRANSPOSE(@)", ["za", "bx", "cy"], "C5"],
    ["TAKE(@,1,2)", ["zb"], "C3"],
    ["DROP(@,,1)", ["bc", "xy"], "C4"],
    ["SORT(@)", ["axy", "zbc"], "D4"],
    ["CHOOSECOLS(@,3,1)", ["cz", "ya"], "C4"],
    ["TOCOL(@)", ["z", "b", "c", "a", "x", "y"], "B8"],
    ["TOROW(@)", ["zbcaxy"], "G3"],
    ["VSTACK(@,@)", ["zbc", "axy", "zbc", "axy"], "D6"],
    ["HSTACK(@,@)", ["zbczbc", "axyaxy"], "G4"],
    ["BYROW(@,LAMBDA(line,COUNTA(line)))", ["3", "3"], "B4"],
    ["UNIQUE(@)", ["zbc", "axy"], "D4"],
  ]) {
    const c = calculator();
    const s = {
      name: "Tickets",
      cells: { A1: "z,b,c;a,x,y", B3: "=" + expr.replaceAll("@", input) },
    };
    const data = c.run([s])[0];
    assert.deepEqual(
      data.slice(2).map((r) => r.slice(1).join("")),
      rows,
      expr,
    );
    assert.equal(c.arrays()[0].B3, "B3:" + end, expr);
    c.dispose();
  }
  const c = calculator();
  let s = {
    name: "Runs",
    cells: {
      A1: 2,
      A2: 1,
      A3: 2,
      B5: "=SORT(UNIQUE(A1:A3))",
      B7: "occupied",
      C5: "=FILTER(A1:A3,A1:A3>1)",
      D5: "=SEQUENCE(A3,2,10,5)",
      F5: "=SUM(D5:E7)",
    },
  };
  assert.equal(c.run([s])[0][4][5], 70);
  function edit(key, value) {
    s = { ...s, cells: editedCells(s.cells, key, value) };
    return c.run([s])[0];
  }
  const expanded = edit("A3", 3);
  assert.equal(expanded[4][1], "#SPILL!");
  assert.equal(expanded[6][1], "occupied");
  assert.equal(expanded[4][5], 135);
  assert.equal(edit("B7", "")[6][1], 3);
  assert.equal(c.arrays()[0].B5, "B5:B7");
  const compact = edit("A3", 1);
  assert.equal(compact[4][5], 25);
  assert.equal(compact[5][2], undefined);
  assert.equal(compact[6][1], undefined);
  assert.equal(c.arrays()[0].D5, "D5:E5");
  c.dispose();
  console.log(
    "11 nested array formulas, blocked growth, range shrink and dependent total passed",
  );
} finally {
  await server.close();
}
