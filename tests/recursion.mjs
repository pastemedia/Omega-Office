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
  const functions = [
    ["MultiplyDown", "=LAMBDA(n,IF(n<=1,1,n*MultiplyDown(n-1)))"],
    ["FibNum", "=LAMBDA(n,IF(n<2,n,FibNum(n-1)+FibNum(n-2)))"],
    ["Countdown", "=LAMBDA(n,IF(n<=0,0,Countdown(n-1)))"],
    ["UnitCost", "=LAMBDA(n,rate,n*IF(ISOMITTED(rate),5,rate))"],
    ["Invoice", "=LAMBDA(n,rate,UnitCost(n,rate))"],
    [
      "Accumulate",
      "=LAMBDA(n,total,IF(n<=0,total,Accumulate(n-1,IF(ISOMITTED(total),0,total)+n)))",
    ],
  ].map(([name, formula]) => ({ name, formula }));
  const examples = [
    ["=MultiplyDown(A1)", 720],
    ["=FibNum(10)", 55],
    ["=Countdown(500)", "#NUM!"],
    ["=MultiplyDown(3)", 6],
    ["=UnitCost(4,)", 20],
    ["=UnitCost(4,0)", 0],
    ["=Invoice(4,)", 20],
    ["=LAMBDA(x,y,IF(ISOMITTED(y),x,y))(5,)", 5],
    ['=LAMBDA(x,IF(ISOMITTED(x),1,2))("")', 2],
    ["=LAMBDA(x,IF(ISOMITTED(x),1,2))(Z1)", 2],
    ["=LET(fn,LAMBDA(x,y,IF(ISOMITTED(x),y,x)),fn(,7))", 7],
    ["=Accumulate(5,)", 15],
    ["=FibNum(25)", "#NUM!"],
    ["=MultiplyDown(7)", 5040],
    ["=LAMBDA(x,y,IF(ISOMITTED(y),1,2))(1,FALSE)", 2],
    ["=LAMBDA(x,y,LET(z,3,IF(ISOMITTED(y),x*z,y)))(2,)", 6],
    ["=IFERROR(Countdown(100),77)", 77],
  ];
  const sheet = {
    name: "Rates",
    functions,
    cells: {
      A1: 6,
      A2: 3,
      C1: "=MAP(A1:A2,MultiplyDown)",
      ...Object.fromEntries(examples.map(([f], i) => ["B" + (i + 1), f])),
    },
  };
  const calc = calculator();
  const rows = calc.run([sheet])[0];
  for (const [i, [f, n]] of examples.entries()) assert.equal(rows[i][1], n, f);
  assert.equal(rows[0][2], 720);
  assert.equal(rows[1][2], 6);
  const edit = { ...sheet, cells: editedCells(sheet.cells, "A1", 4) };
  assert.equal(calc.run([edit])[0][0][1], 24);
  assert.equal(calc.run([sheet])[0][0][1], 720);
  console.log(
    "Omitted slots, explicit blanks, nested recursive calls, depth and call limits, dependency edits and undo passed",
  );
  calc.dispose();
} finally {
  await server.close();
}
