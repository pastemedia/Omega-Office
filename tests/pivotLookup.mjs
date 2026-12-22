import { createServer } from "vite";
import assert from "node:assert/strict";
const server = await createServer({
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
});
try {
  const { calculator } = await server.ssrLoadModule("/src/engine.ts");
  const { nativeAnchors } = await server.ssrLoadModule("/src/pivotLookup.ts");
  const c = calculator();
  const source = {
    name: "Orders",
    cells: { A1: "Job", B1: "Copies", C1: "Press" },
  };
  const pivot = {
    name: "Pivot 1",
    pivot: {
      source: "Orders",
      row: 0,
      column: 2,
      value: 1,
      op: "Sum",
      end: 7,
      totals: true,
      additional: [{ op: "Average", value: 1 }],
    },
    cells: {
      A1: "Job",
      B1: "Digital · Sum of Copies",
      C1: "Digital · Average of Copies",
      D1: "Offset · Sum of Copies",
      E1: "Offset · Average of Copies",
      A2: "Books",
      B2: 400,
      C2: 200,
      D2: 1100,
      E2: 550,
      A3: "Labels",
      B3: 250,
      C3: 250,
      D3: 500,
      E3: 500,
      A4: "Grand Total",
      B4: 650,
      C4: 650 / 3,
      D4: 1600,
      E4: 1600 / 3,
    },
  };
  const anchor = "'Pivot 1'!$B$2";
  const f = (field, pairs = "", a = anchor) =>
    '=GETPIVOTDATA("' + field + '",' + a + (pairs ? "," + pairs : "") + ")";
  const pairs = '"Press","Digital","Job",B1';
  const board = {
    name: "Dashboard",
    cells: {
      B1: "books",
      A1: f("SUM of copies", pairs),
      A2: f("Average of Copies", pairs),
      A3: f("Copies", pairs),
      A4: f("Sum of Copies", '"Press","Offset"'),
      A5: f("Sum of Copies", '"Job","Books"'),
      A6: f("Sum of Copies", pairs, "'Pivot 1'!F8"),
      A7: f("Sum of Copies", pairs + ',"Job","Labels"'),
      A8: f("Sum of Copies", '"Job","Missing","Press","Digital"'),
      A9: f("Unknown", pairs),
      A10: "=A1*2",
      A11: f("Sum of Copies", pairs, "Orders!A1"),
      A12: f("Sum of Copies", '"Job","Books","Press","offset"'),
    },
  };
  const get = (p = pivot, b = board) =>
    c.run([source, p, b])[2].map((r) => r[0]);
  const err = "#REF!";
  assert.deepEqual(get(), [
    400,
    200,
    err,
    1600,
    err,
    err,
    err,
    err,
    err,
    800,
    err,
    1100,
  ]);
  assert.equal(
    get(pivot, { ...board, cells: { ...board.cells, B1: "Labels" } })[0],
    250,
  );
  const changed = {
    ...pivot,
    cells: { ...pivot.cells, A2: "Labels", A3: "Books", B3: 800 },
  };
  assert.equal(get(changed)[9], 1600);
  assert.equal(
    get({ ...pivot, cells: { ...pivot.cells, A3: "BOOKS" } })[0],
    err,
  );
  assert.equal(
    get({ ...pivot, pivot: { ...pivot.pivot, totals: false } })[3],
    err,
  );
  const targets = new Map([
    ["pivot 1", { name: "Excel Pivot 4", sheet: pivot }],
  ]);
  const expr =
    "IFERROR(GETPIVOTDATA(B2,'Pivot 1'!B5),\"GETPIVOTDATA(B2,'Pivot 1'!B5)\")";
  assert.equal(
    nativeAnchors(expr.replaceAll("B5", "B2"), targets),
    expr.replaceAll("B5", "B2").replace("'Pivot 1'!B2", "'Excel Pivot 4'!$A$1"),
  );
  assert.equal(nativeAnchors(expr, targets), expr);
  const imported = {
    name: pivot.name,
    cells: {
      B1: "Press",
      A2: "Job",
      B2: "Digital",
      C2: "Offset",
      D2: "Grand Total",
      A3: "Books",
      B3: 400,
      C3: 1100,
      D3: 1500,
      A4: "Grand Total",
      B4: 650,
      C4: 1600,
      D4: 2250,
    },
    nativeViews: [
      {
        config: { ...pivot.pivot, additional: [] },
        headers: Object.entries(source.cells),
        lookup: {
          x: 0,
          y: 0,
          right: 3,
          bottom: 3,
          first: 2,
          rowTotals: true,
          captions: ["Sales"],
        },
      },
    ],
  };
  assert.deepEqual(
    get(imported, {
      ...board,
      cells: {
        A1: f("Sales"),
        A2: f("Copies", '"Job","Books"'),
        A3: f("Sum of Copies", '"Press","Digital"'),
      },
    }).slice(0, 3),
    [2250, 1500, 650],
  );
  c.dispose();
  console.log(
    "GETPIVOTDATA captions, ambiguous measures, row reordering, invalid fields, totals, anchor and dependent checks passed",
  );
} finally {
  await server.close();
}
