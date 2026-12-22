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
  const { localFormula } = await server.ssrLoadModule("/src/localFormula.ts");
  const calc = calculator();
  const examples = [
    [
      "=MAP(A1:B2,LAMBDA(item,item*2))",
      [
        [4, 6],
        [8, 10],
      ],
    ],
    ["=MAP(A1:A2,B1:B2,LAMBDA(qty,rate,qty*rate))", [[6], [20]]],
    ["=BYROW(A1:B2,LAMBDA(line,SUM(line)))", [[5], [9]]],
    ["=BYCOL(A1:B2,LAMBDA(group,AVERAGE(group)))", [[3, 4]]],
    ["=REDUCE(0,A1:B2,LAMBDA(total,n,total+n))", [[14]]],
    [
      "=SCAN(0,A1:B2,LAMBDA(total,n,total+n))",
      [
        [2, 5],
        [9, 14],
      ],
    ],
    [
      "=MAKEARRAY(2,3,LAMBDA(ri,ci,ri*ci))",
      [
        [1, 2, 3],
        [2, 4, 6],
      ],
    ],
    ["=LET(mult,3,scale,LAMBDA(x,x*mult),MAP(A1:A2,scale))", [[6], [12]]],
    [
      "=MAP(SEQUENCE(3),LAMBDA(n,REDUCE(n,A1:A2,LAMBDA(acc,x,acc+x*n))))",
      [[7], [14], [21]],
    ],
    [
      "=BYROW(MAKEARRAY(2,3,LAMBDA(ri,ci,ri+ci)),LAMBDA(line,SUM(line)))",
      [[9], [12]],
    ],
    ["=SUM(MAP(A1:A2,LAMBDA(x,x+1)))", [[8]]],
    ["=MAP(A1:A2,LAMBDA(x,y,x*y))", [["#VALUE!"]]],
    ["=REDUCE(1,A1:B2,LAMBDA(acc,v,acc*v))", [[120]]],
    ["=MAP(A1:A2,LAMBDA(x,IFERROR(10/(x-2),0)))", [[0], [5]]],
    ['=MAP(A1:A2,LAMBDA(n,"Batch "&n))', [["Batch 2"], ["Batch 4"]]],
    ["=SCAN(10,A1:A2,LAMBDA(total,x,total-x))", [[8], [4]]],
    ["=BYROW(A1:B2,LAMBDA(line,SUM(line)+$A$1))", [[7], [11]]],
    ["=LET(values,A1:A2,MAP(values,LAMBDA(x,x+1)))", [[3], [5]]],
    ["=MAP(A1:A2,LAMBDA(n,LET(tax,0.5,n*tax)))", [[1], [2]]],
    [
      "=REDUCE(0,A1:A2,LAMBDA(t,x,t+REDUCE(x,B1:B2,LAMBDA(acc,v,acc+v))))",
      [[22]],
    ],
    ["=REDUCE(0,A1:A2,LAMBDA(t,x,t+1))", [[2]]],
    ["=REDUCE(,A1:B2,LAMBDA(acc,n,acc*n))", [[120]]],
    [
      "=SCAN(,A1:B2,LAMBDA(acc,n,acc+n))",
      [
        [2, 5],
        [9, 14],
      ],
    ],
    ["=REDUCE(0,A1:A100001,LAMBDA(acc,n,acc+n))", [["#VALUE!"]]],
    ["=MAKEARRAY(1,1,LAMBDA(ri,ci,ri+ci))", [[2]]],
  ];
  const source = {
    name: "Press",
    cells: {
      A1: 2,
      A2: 4,
      B1: 3,
      B2: 5,
      ...Object.fromEntries(examples.map(([f], i) => ["D" + (i * 4 + 1), f])),
    },
  };
  const values = calc.run([source])[0];
  for (const [i, [f, rows]] of examples.entries()) {
    const actual = rows.map((row, y) =>
      row.map((_, x) => values[i * 4 + y]?.[3 + x]),
    );
    assert.deepEqual(actual, rows, f + " -> " + localFormula(f));
  }
  assert.equal(calc.arrays()[0].D1, "D1:E2");
  const edit = { ...source, cells: editedCells(source.cells, "A1", 10) };
  const changed = calc.run([edit])[0];
  assert.equal(changed[0][3], 20);
  assert.equal(changed[4][3], 30);
  assert.equal(changed[16][3], 22);
  assert.equal(changed[21][4], 22);
  assert.equal(calc.run([source])[0][0][3], 4);
  console.log(
    "Six array helpers, nested scope, dependency refresh, edit and undo passed",
  );
  calc.dispose();
} finally {
  await server.close();
}
