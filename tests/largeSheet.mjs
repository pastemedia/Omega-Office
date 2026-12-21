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
  const calc = calculator();
  const source = { name: "Orders", cells: { B1: "=SUM(A1:A25000)" } };
  for (let i = 1; i <= 25000; i++) source.cells["A" + i] = i;
  const expected = (25000 * 25001) / 2;
  assert.equal(calc.run([source])[0][0][1], expected);
  let changed = { ...source, cells: editedCells(source.cells, "A1000", 88) };
  assert.equal(calc.run([changed])[0][0][1], expected - 912);
  assert.equal(calc.run([source])[0][0][1], expected);
  const full = calculator();
  assert.equal(calc.run([changed])[0][0][1], full.run([changed])[0][0][1]);
  let edits = 0;
  const sample = {
    ...source,
    cells: new Proxy(source.cells, {
      ownKeys(t) {
        edits++;
        return Reflect.ownKeys(t);
      },
    }),
  };
  calc.run([sample]);
  changed = { ...sample, cells: editedCells(sample.cells, "A2000", 10) };
  edits = 0;
  assert.equal(calc.run([changed])[0][0][1], expected - 1990);
  assert.equal(edits, 0);
  assert.equal(calc.run([sample])[0][0][1], expected);
  assert.equal(edits, 0, "undo should not enumerate the sheet");
  const bulk = { ...source, cells: { A1: 7, B1: "=SUM(A1:A25000)" } };
  assert.equal(calc.run([bulk])[0][0][1], 7);
  assert.equal(calc.run([source])[0][0][1], expected);
  calc.dispose();
  full.dispose();
  console.log(
    "25,000-row calculation, fast edit, undo and full recalculation matched",
  );
} finally {
  await server.close();
}
