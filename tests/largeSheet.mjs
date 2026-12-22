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
  const { historyEntry, restoreHistory } = await server.ssrLoadModule(
    "/src/cellHistory.ts",
  );
  const past = [],
    future = [];
  const control = { name: "Other", cells: { A1: 1 } };
  let current = [control, source];
  const edit = (key, value) => {
    const next = [
      control,
      { ...current[1], cells: editedCells(current[1].cells, key, value) },
    ];
    const entry = historyEntry(1, current, next);
    assert.ok(!("snapshot" in entry));
    past.push(entry);
    current = next;
  };
  const step = (from, to) => {
    const restored = restoreHistory(from.pop(), current);
    assert.equal(restored.index, 1);
    to.push(historyEntry(1, current, restored.data));
    current = restored.data;
    assert.equal(current[0], control);
  };
  edit("D2", false);
  edit("D2", 0);
  edit("D2", "");
  edit("D2", "=A1");
  for (let i = 1; i <= 36; i++) edit("A1", i + 1);
  assert.ok(JSON.stringify(past).length < 4096);
  while (past.length) step(past, future);
  assert.equal(current[1].cells.A1, 1);
  assert.equal(Object.hasOwn(current[1].cells, "D2"), false);
  while (future.length) step(future, past);
  assert.equal(current[1].cells.A1, 37);
  assert.equal(current[1].cells.D2, "=A1");
  assert.equal(calc.run(current)[1][0][1], expected + 36);
  const formatted = [
    control,
    {
      ...current[1],
      formats: { A1: "yyyy-mm-dd" },
      cells: editedCells(current[1].cells, "A1", 44000),
    },
  ];
  assert.equal(
    restoreHistory(historyEntry(1, current, formatted), formatted).data,
    current,
  );
  assert.equal(
    restoreHistory(historyEntry(1, current, [source]), [source]).data,
    current,
  );
  console.log(
    "Forty compact undo and redo entries, empty cells, formatting and sheet deletion fallback passed",
  );
  calc.dispose();
  full.dispose();
  console.log(
    "25,000-row calculation, fast edit, undo and full recalculation matched",
  );
} finally {
  await server.close();
}
