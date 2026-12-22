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
    ["=LET(rate,2,fee,LAMBDA(x,x*rate),LET(rate,4,fee(10)+fee(rate)))", 28],
    ["=LET(double,LAMBDA(x,x*2),quad,LAMBDA(x,double(double(x))),quad(3))", 12],
    ["=LET(qty,A1,rate,B1,gross,qty*rate,gross+gross*10%)", 110],
    ["=LET(total,A1+B1,total*total)", 625],
    ['=LET(name,"Team, ""North""",name&" name")', 'Team, "North" name'],
    ["=LET(amount,2,LET(amount,amount+3,AMOUNT*2)+amount)", 12],
    ["=LET(items,A1:A3,SUM(items)+MAX(items))", 17],
    ["=IF(A1>2,LET(x,4,x+2)*2,0)", 12],
    ["=LAMBDA(x,y,x^2+y)(A1+1,MAX(A1:A3))", 41],
    ["=LET(rate,5,LAMBDA(rate,qty,rate*qty)(rate+1,3))", 18],
    ["=LET(rate,5,'rate'!A1+rate)", 8],
    ["=LET(rate,2,rate!A1+RATE)", 5],
    ['=LET(text,4,TEXT(text,"0"))', "4"],
    ["=LET(x,1,LET(y,x+1,y)+LET(y,7,y))", 9],
    ['=LET(ref,"B1",INDIRECT(ref)*2)', 40],
    ["=LET(C1,2,C1)", "#VALUE!"],
    ["=LET(x,1,x,2,x)", "#VALUE!"],
    ["=LET(a,1)", "#VALUE!"],
    ["=LAMBDA(x,y,x+y)(3)", "#VALUE!"],
    ["=LET(x,RAND(),x-x)", "#VALUE!"],
    ["=LET(x,0,IFERROR(10/x,42))", 42],
    ["=LET(x,2,x+1E3)", 1002],
    ["=LET(x,2,5*LET(y,3,y+x))", 25],
  ];
  const sheet = {
    name: "Orders",
    cells: {
      A1: 5,
      A2: 3,
      A3: 4,
      B1: 20,
      D1: "=LET(n,3,SEQUENCE(n,2))",
      ...Object.fromEntries(examples.map(([f], i) => ["C" + (i + 1), f])),
    },
  };
  const rate = { name: "rate", cells: { A1: 3 } };
  const rows = calc.run([sheet, rate])[0];
  for (const [i, [f, want]] of examples.entries())
    assert.equal(rows[i][2], want, f + " -> " + localFormula(f));
  assert.equal(rows[2][4], 6);
  assert.equal(calc.arrays()[0].D1, "D1:E3");
  const edit = { ...sheet, cells: editedCells(sheet.cells, "A1", 10) };
  assert.equal(calc.run([edit, rate])[0][2][2], 220);
  assert.equal(calc.run([sheet, rate])[0][2][2], 110);
  const huge =
    "=LET(base,1," +
    Array.from({ length: 32 }, (_, i) => {
      const prev = i ? "term_" + i : "base";
      return "term_" + (i + 1) + "," + prev + "+" + prev + ",";
    }).join("") +
    "term_32)";
  assert.equal(localFormula(huge), "=#VALUE!");
  const { changeStructure } = await server.ssrLoadModule(
    "/src/workbookTools.ts",
  );
  const priced = {
    name: "Press",
    cells: { A1: "=Price(10)" },
    functions: [
      { name: "Price", formula: "=LAMBDA(n,n*Rates!$A$1)" },
      { name: "Labelled", formula: '=LAMBDA(n,"Rates!"&n)' },
    ],
  };
  const rates = { name: "Rates", cells: { A1: 7 } };
  const renamed = changeStructure(
    [priced, rates],
    1,
    "Rename",
    "A1",
    "Sam's rates",
  );
  assert.equal(
    renamed[0].functions[0].formula,
    "=LAMBDA(n,n*'Sam''s rates'!$A$1)",
  );
  assert.equal(renamed[0].functions[1].formula, priced.functions[1].formula);
  assert.equal(calc.run(renamed)[0][0][0], 70);
  assert.equal(
    localFormula(
      "=RepeatMe(3)",
      "calculate",
      new Map([["REPEATME", "=LAMBDA(n,RepeatMe(n))"]]),
    ),
    "=#VALUE!",
  );
  calc.dispose();
  console.log(
    "LET, direct LAMBDA, lexical scope, spill ranges, edit, undo and expansion limits passed",
  );
} finally {
  await server.close();
}
