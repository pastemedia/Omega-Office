import { createServer } from "vite";
import assert from "node:assert/strict";
const server = await createServer({
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  appType: "custom",
});
try {
  const { calculator, formulaNames } =
    await server.ssrLoadModule("/src/engine.ts");
  const calc = calculator();
  const cells = {
    A1: -100,
    A2: 230,
    A3: -132,
    B1: -1000,
    B2: 10,
    C1: 45000,
    C2: 45365,
  };
  const cases = [];
  function test(formula, value) {
    const key = "F" + (cases.length + 1);
    cells[key] = "=" + formula;
    cases.push([formula, value]);
  }
  test("IRR(A1:A3,0.09)", 0.1);
  test("IRR(A1:A3,0.25)", 0.2);
  test("IRR(B1:B2)", -0.99);
  test("IRR(A1:A1)", "#NUM!");
  test("XIRR(B1:B2,C1:C2)", -0.99);
  test("IFERROR(XIRR(B1:B2,C1:C1),-1)", -1);
  test("VDB(2400,300,10,0.5,1.5)", 432);
  test("VDB(2400,300,10,0,10)", 2100);
  test("VDB(2400,300,10,2,11)", "#NUM!");
  test("FIXED(-1250,-2)", "-1,300");
  test("DOLLAR(3456.5)", "$3,456.50");
  test("COUPPCD(DATE(2024,2,29),DATE(2025,8,31),2,1)-DATE(2024,2,29)", 0);
  test("COUPNCD(DATE(2024,2,29),DATE(2025,8,30),2,1)-DATE(2024,8,30)", 0);
  test("COUPDAYBS(DATE(2024,3,31),DATE(2025,8,31),2,4)", 31);
  test("COUPDAYS(45000,45360,2,3)", 182.5);
  test("COUPDAYS(45000,45360,4,2)", 90);
  test("COUPNUM(45000,45000,4)", "#NUM!");
  test("PRICE(DATE(2024,7,1),DATE(2025,1,1),0.1,0.06,100,1)", 110 / 1.03 - 5);
  test("YIELD(DATE(2024,7,1),DATE(2025,1,1),0.1,105,100,1)", 0);
  // Independent cash-flow expansion, including long bonds and near-zero rates.
  for (const f of [1, 2, 4])
    for (const years of [1, 5, 30, 80])
      for (const rate of [0, 0.043])
        for (const y of [0, 1e-8, 0.065, 0.22]) {
          let expected = 0,
            weighted = 0;
          const n = years * f;
          for (let t = 1; t <= n; t++) {
            const flow =
              ((100 * rate) / f + (t === n ? 100 : 0)) / (1 + y / f) ** t;
            expected += flow;
            weighted += (flow * t) / f;
          }
          const args =
            "DATE(2000,1,1),DATE(" + (2000 + years) + ",1,1)," + rate + ",";
          test("PRICE(" + args + y + ",100," + f + ")", expected);
          test("YIELD(" + args + expected + ",100," + f + ")", y);
          test("DURATION(" + args + y + "," + f + ")", weighted / expected);
          test(
            "MDURATION(" + args + y + "," + f + ")",
            weighted / expected / (1 + y / f),
          );
        }
  const values = calc.run([{ name: "Finance", cells }])[0];
  for (const [i, [formula, expected]] of cases.entries()) {
    const actual = values[i]?.[5];
    if (typeof expected === "number")
      assert.ok(
        typeof actual === "number" &&
          Math.abs(actual - expected) < 1e-8 * Math.max(1, Math.abs(expected)),
        formula + " returned " + actual + ", expected " + expected,
      );
    else assert.equal(actual, expected, formula);
  }
  console.log(
    cases.length +
      " financial checks passed across " +
      formulaNames.length +
      " registered functions",
  );
  calc.dispose();
} finally {
  await server.close();
}
