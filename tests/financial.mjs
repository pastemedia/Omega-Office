import { aggregateTests } from "./aggregate.mjs";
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
  aggregateTests(calculator);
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
  Object.assign(cells, {
    D1: 0,
    D2: 1,
    D3: 2,
    D4: 3,
    E1: 0.2,
    E2: 0.3,
    E3: 0.1,
    E4: 0.4,
    H1: 8,
    H2: 3,
    H3: 8,
    H4: 3,
    H5: "skip",
    H6: true,
    I1: "=MODE.MULT(H1:H6)",
    I5: "=MODE.MULT(3,4,4,3)",
    J1: "=1/0",
    K1: 1,
    K2: 3,
    K3: 3,
    K4: 8,
    L1: "A",
    L2: "B",
    L3: "C",
    L4: "D",
    M1: 2,
    N1: 5,
    O1: 8,
    M2: 20,
    N2: 50,
    O2: 80,
  });
  const cases = [];
  function test(formula, value) {
    const key = "F" + (cases.length + 1);
    cells[key] = "=" + formula;
    cases.push([formula, value]);
  }
  for (const [expr, want] of [
    ["LOOKUP(3,K1:K4,L1:L4)", "C"],
    ["LOOKUP(5,K1:L4)", "C"],
    ["LOOKUP(6,M1:O2)", 50],
    ["LOOKUP(8,M1:O1,M2:O2)", 80],
    ['LOOKUP("b",L1:L4,K1:K4)', 3],
    ['LOOKUP(2,1/(L1:L6<>""),K1:K6)', 8],
    ["LOOKUP(0,K1:L4)", "#N/A"],
    ["LOOKUP(9,K1:K4,L1:L3)", "#N/A"],
    ["LOOKUP(1,K1:K4,J1:J4)", "#DIV/0!"],
    ["GESTEP(0)", 1],
    ["GESTEP(-1)", 0],
    ["GESTEP(9,9)", 1],
    ["GESTEP(3,4)", 0],
    ['CONVERT(1,"m","s")', "#N/A"],
    ['CONVERT(1,"KG","g")', "#N/A"],
    ['CONVERT(1,"bogus","m")', "#N/A"],
    ['CONVERT("bad","ft","m")', "#VALUE!"],
    ["PROB(D1:D4,E1:E4,2)", 0.1],
    ["PROB(D1:D4,E1:E4,1,3)", 0.8],
    ["PROB(D1:D4,E1:E4,1.5,2.5)", 0.1],
    ["PROB(D1:D4,E1:E4,5)", 0],
    ["PROB(D1:D3,E1:E3,1)", "#NUM!"],
    ["PROB(D1:D3,E1:E4,1)", "#N/A"],
    ["PROB(D1:D4,D1:D4,1)", "#NUM!"],
    ["PROB(D1:D4,J1:J4,1)", "#DIV/0!"],
    ["MODE(H1:H2,H3:H6)", 8],
    ["MODE.SNGL(H1:H6,3)", 3],
    ["MODE(1,2,2,3)", 2],
    ["MODE.SNGL(H1:H2)", "#N/A"],
    ["MODE.SNGL(H1:H4,J1)", "#DIV/0!"],
    ["N(TRUE())", 1],
    ["N(FALSE())", 0],
    ['N("7")', 0],
    ["N(DATE(2024,1,1))", 45292],
    ["N(J1)", "#DIV/0!"],
    ["TYPE(TRUE())", 4],
    ['TYPE("123")', 2],
    ["TYPE(1/0)", 16],
    ["TYPE(D1:D4)", 64],
    ["TYPE(123)", 1],
    ["TYPE(J2)", 1],
    ["ERROR.TYPE(J1)", 2],
    ['ERROR.TYPE(VALUE("oops"))', 3],
    ["ERROR.TYPE(SQRT(-1))", 6],
    ["ERROR.TYPE(NA())", 7],
    ["ERROR.TYPE(D2)", "#N/A"],
  ])
    test(expr, want);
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
  // Microsoft Support worked examples. Check the inverse using the unrounded price.
  const first =
    "DATE(2008,11,11),DATE(2021,3,1),DATE(2008,10,15),DATE(2009,3,1),0.0785,";
  const last = "DATE(2008,2,7),DATE(2008,6,15),DATE(2007,10,15),0.0375,";
  test("ODDFPRICE(" + first + "0.0625,100,2,1)", 113.59771747);
  test("ODDFYIELD(" + first + "113.59771747,100,2,1)", 0.0625);
  test("ODDLPRICE(" + last + "0.0405,100,2,0)", 99.878286015);
  test("ODDLYIELD(" + last + "99.878286015,100,2,0)", 0.0405);
  test(
    "ODDLYIELD(DATE(2008,4,20),DATE(2008,6,15),DATE(2007,12,24),0.0375,99.875,100,2,0)",
    0.045192235629,
  );
  test(
    "ACCRINT(DATE(2008,3,5),DATE(2008,8,31),DATE(2008,5,1),0.1,,2,0)",
    (100 * 56) / 360,
  );
  test(
    "ACCRINT(DATE(2023,10,1),DATE(2024,1,1),DATE(2024,4,1),0.08,1000,2,0,FALSE)",
    20,
  );
  test(
    "ACCRINT(DATE(2023,10,1),DATE(2024,1,1),DATE(2024,4,1),0.08,1000,2)",
    40,
  );
  test(
    "ACCRINT(DATE(2024,2,29),DATE(2024,8,31),DATE(2024,3,1),0.08,1000,2,1)",
    40 / 184,
  );
  for (const basis of [2, 3])
    test(
      "ACCRINT(45000,45100,45090,0.1,1000,2," + basis + ")",
      9000 / (basis === 2 ? 360 : 365),
    );
  for (const formula of [
    "ACCRINT(45000,45100,45090,0.1,0,2)",
    "ACCRINT(45000,45100,45000,0.1,1000,2)",
    "ACCRINT(45000,45100,45001,0.1,1000,3)",
    "ODDFPRICE(" + first + "-0.1,100,2)",
    "ODDFYIELD(" + first + "0,100,2)",
    "ODDLPRICE(" + last + "0.03,0,2)",
    "ODDLYIELD(" + last + "100,100,2,5)",
    "ODDFPRICE(45000,45900,44900,45100,0.05,0.1,100,2)",
    "ODDLPRICE(45000,45100,45001,0.05,0.1,100,2)",
  ])
    test(formula, "#NUM!");
  // Expand each payment independently for short and long first coupons.
  for (const f of [1, 2, 4])
    for (const basis of [0, 4])
      for (const y of [0, 0.04, 0.18])
        for (const months of [2, 16]) {
          const coupon = 6 / f,
            term = 12 / f,
            discount = 1 + y / f;
          const issue = "DATE(2025," + (1 - months) + ",1)";
          const args =
            "DATE(2024,12,1),DATE(2028,1,1)," + issue + ",DATE(2025,1,1),0.06,";
          const tail = ",100," + f + "," + basis + ")";
          let clean =
            (coupon * months) / term / discount ** (1 / term) -
            (coupon * (months - 1)) / term;
          for (let i = 1; i <= 3 * f; i++)
            clean +=
              (coupon + (i === 3 * f ? 100 : 0)) / discount ** (i + 1 / term);
          test("ODDFPRICE(" + args + y + tail, clean);
          test("ODDFYIELD(" + args + clean + tail, y);
          const lastArgs =
            "DATE(2024,2,1),DATE(2024," +
            (1 + months) +
            ",1),DATE(2024,1,1),0.06,";
          const price =
            (100 + (6 * months) / 12) / (1 + (y * (months - 1)) / 12) - 6 / 12;
          test("ODDLPRICE(" + lastArgs + y + tail, price);
          test("ODDLYIELD(" + lastArgs + price + tail, y);
        }
  for (const [expr, want] of [
    ['VALUE("($1,234.50)")', -1234.5],
    ['VALUE("₹1,500")', 1500],
    ['VALUE("2.5E-2%")', 0.00025],
    ['VALUE("12:30 PM")', 12.5 / 24],
    ['VALUE("2024-02-29 06:00")', 45351.25],
    ['VALUE("02/29/1900")', 60],
    ['VALUE("1900-01-01")', 1],
    ['VALUE("2025-02-29")', "#VALUE!"],
    ['VALUE("1,2,34")', "#VALUE!"],
    ['VALUE("12:60")', "#VALUE!"],
    ['VALUE("not a number")', "#VALUE!"],
    ['VALUE("")', "#VALUE!"],
    ['NUMBERVALUE("2,5E+3%",",",".")', 25],
    ["PERMUT(100,3)", 970200],
    ["PERMUT(6.9,2.5)", 30],
    ["PERMUT(5,0)", 1],
    ["PERMUT(3,4)", "#NUM!"],
    ["PERMUT(200,200)", "#NUM!"],
    ["BINOM.DIST.RANGE(60,0.75,48,50)", 0.18639015219557564],
    ["BINOM.DIST.RANGE(10,0.5,3)", 120 / 1024],
    ["BINOM.DIST.RANGE(1000,0.5,500)", 0.0252250181783608],
    ["BINOM.DIST.RANGE(100,0.5,100)*2^100", 1],
    ["BINOM.DIST.RANGE(10,0,0,2)", 1],
    ["BINOM.DIST.RANGE(10,1,1,9)", 0],
    ["BINOM.DIST.RANGE(10,1.1,1,2)", "#NUM!"],
    ["BINOM.DIST.RANGE(5,0.1,3,2)", "#NUM!"],
  ])
    test(expr, want);
  test('VALUE("₹12,34,567.89")', 1234567.89);
  test('NUMBERVALUE("1.23",","," ")', "#VALUE!");
  test("PERMUT(10,7)", 604800);
  for (const [from, to, input, expected] of [
    ["m", "cm", 1, 100],
    ["mi", "km", 1, 1.609344],
    ["ft", "in", 1, 12],
    ["in", "mm", 1, 25.4],
    ["kg", "g", 2.5, 2500],
    ["lbm", "grain", 1, 7000],
    ["lbm", "kg", 1, 0.45359237],
    ["day", "sec", 1, 86400],
    ["hr", "ms", 1, 3600000],
    ["atm", "Pa", 1, 101325],
    ["N", "dyn", 1, 100000],
    ["kWh", "J", 1, 3600000],
    ["kW", "W", 1, 1000],
    ["ga", "T", 10000, 1],
    ["km/hr", "m/s", 36, 10],
    ["mph", "km/h", 60, 96.56064],
    ["kn", "km/h", 1, 1.852],
    ["Mibyte", "byte", 1, 1048576],
    ["Mbyte", "bit", 1, 8000000],
    ["Gibit", "Mibyte", 1, 128],
    ["ha", "m2", 1, 10000],
    ["km^2", "m2", 1, 1000000],
    ["m2", "cm2", 1, 10000],
    ["m3", "L", 1, 1000],
    ["cm^3", "ml", 1, 1],
    ["gal", "qt", 1, 4],
    ["uk_gal", "L", 1, 4.54609],
    ["F", "C", 32, 0],
    ["C", "F", -40, -40],
    ["K", "C", 273.15, 0],
    ["C", "K", 100, 373.15],
    ["Rank", "K", 180, 100],
    ["Reau", "F", 80, 212],
    ["mK", "C", 273150, 0],
  ]) {
    test("CONVERT(" + input + ',"' + from + '","' + to + '")', expected);
    test("CONVERT(" + expected + ',"' + to + '","' + from + '")', input);
  }
  const values = calc.run([{ name: "Finance", cells }])[0];
  assert.deepEqual(
    [0, 1, 4, 5].map((i) => values[i][8]),
    [8, 3, 3, 4],
  );
  assert.equal(calc.arrays()[0].I1, "I1:I2");
  assert.equal(calc.arrays()[0].I5, "I5:I6");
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
  const changed = calc.run([
    { name: "Finance", cells: { ...cells, H3: 3 } },
  ])[0];
  assert.equal(changed[0][8], 3);
  assert.equal(changed[1][8], undefined);
  assert.equal(calc.arrays()[0].I1, "I1:I1");
  assert.equal(values[1][8], 3);
  const restored = calc.run([{ name: "Finance", cells }])[0];
  assert.deepEqual([restored[0][8], restored[1][8]], [8, 3]);
  console.log(
    cases.length +
      " finance, engineering, lookup and statistics checks passed across " +
      formulaNames.length +
      " registered functions",
  );
  const { editedCells } = await server.ssrLoadModule("/src/engine.ts");
  const base = {
    name: "Orders",
    names: { amounts: "A1:A2" },
    cells: {
      A1: 5,
      A2: 7,
      A3: "A1",
      A4: "A2",
      A5: "A3",
      A6: "Rates",
      B1: "=INDIRECT(A3)",
      B2: '=SUM(INDIRECT("$A$1:A2"))',
      B3: '=INDIRECT("R[-1]C[-1]",FALSE)',
      B4: '=INDIRECT("A"&ROW())',
      B5: "=INDIRECT(INDIRECT(A5))",
      B6: '=SUM(INDIRECT("Amounts"))',
      C1: '=INDIRECT(A6&"!A1")',
      C2: '=INDIRECT("missing!A1")',
      C3: '=INDIRECT("A1")+INDIRECT("A2")',
      C4: '=INDIRECT("C4")',
      C5: '=INDIRECT("A1+1")',
      C6: '=IFERROR(INDIRECT("XFE1"),-1)',
      D1: '=INDIRECT("R2C1",0)',
      D2: '=INDIRECT(IF(A1=5,"A2","A1"))',
      D3: '=INDIRECT("A1048577")',
      D4: '=INDIRECT("[book.xlsx]Rates!A1")',
      D5: '=INDIRECT("A1:A100001")',
      D6: '="INDIRECT(A1)"',
      E1: "=B1*2",
      E2: "=INDIRECT(ADDRESS(2,1))",
      E3: '=INDIRECT("A"&COLUMN(A1))',
      E4: '=INDIRECT("A"&ROUNDDOWN(2.9,0))',
      E5: "=INDIRECT(A4)",
      E6: '=INDIRECT("A2")',
    },
  };
  const rates = { name: "Rates", cells: { A1: 11 } },
    other = { name: "West's Rate", cells: { A1: 13 } };
  const run = (s = base) => calc.run([s, rates, other])[0];
  const firstValues = run();
  for (const [col, expected] of [
    [1, [5, 12, 7, "A2", 5, 12]],
    [2, [11, "#REF!", 12, "#CYCLE!", "#REF!", -1]],
    [3, [7, 7, "#REF!", "#REF!", "#REF!", "INDIRECT(A1)"]],
    [4, [10, 7, 5, 7, 7, 7]],
  ])
    assert.deepEqual(
      firstValues.map((row) => row[col]),
      expected,
    );
  const edit = (s, k, v) => ({ ...s, cells: editedCells(s.cells, k, v) });
  const changedAddress = edit(base, "A3", "A2");
  assert.equal(run(changedAddress)[0][4], 14);
  assert.equal(run(edit(changedAddress, "A2", 42))[4][1], 42);
  assert.equal(run(changedAddress)[4][1], 7);
  assert.equal(run()[0][4], 10);
  assert.equal(run(edit(base, "A6", "''West''s Rate'"))[0][2], 13);
  assert.equal(run(edit(base, "B1", 99))[0][4], 198);
  assert.equal(run()[0][4], 10);
  console.log(
    "INDIRECT passed 24 address cases and 7 selector, target, undo and replacement checks",
  );
  const orders = {
    name: "West's sales",
    tables: [{ name: "Orders", ref: "A1:C3" }],
    cells: {
      A1: "Qty",
      B1: "Unit price",
      C1: "Amount",
      A2: 5,
      B2: 10,
      A3: 7,
      B3: 20,
      C2: "=[@Qty]*[@[Unit price]]",
      C3: "=Orders[[#This Row],[Qty]]*Orders[[#This Row],[Unit price]]",
      D1: "=SUM(Orders)",
      D2: "=SUM(Orders[[#Data],[Qty]:[Unit price]])",
      D3: "=SUM(Orders[Amount])",
      E1: "=Orders[[#Headers],[Unit price]]",
      E2: "=Orders[@Qty]",
      E3: "=SUM(orders[qty])",
      F1: '="Orders[Amount]"',
      F2: "=Orders[Missing]",
      F3: '=SUM(INDIRECT("Orders[Amount]"))',
    },
  };
  const report = {
    name: "Summary",
    cells: {
      A1: "=SUM(Orders[Amount])",
      A2: "=ROWS(Orders[#All])",
      A3: "=COUNT(Orders[#Data])",
    },
  };
  const readOrders = (s) => calc.run([s, report]);
  const [lines, summary] = readOrders(orders);
  assert.deepEqual(
    lines.map((a) => a.slice(3)),
    [
      [232, "Unit price", "Orders[Amount]"],
      [42, 5, "#REF!"],
      [190, 12, 190],
    ],
  );
  assert.deepEqual(summary, [[190], [3], [6]]);
  assert.equal(readOrders(edit(orders, "B2", 30))[1][0][0], 290);
  assert.equal(readOrders(edit(orders, "C1", "Total"))[1][0][0], "#REF!");
  assert.equal(
    readOrders({
      ...orders,
      tables: [{ name: "Orders", ref: "A1:C2" }],
    })[1][0][0],
    50,
  );
  assert.equal(readOrders(orders)[1][0][0], 190);
  console.log(
    "Table columns, current rows, headers, recalculation, resize and cross-sheet summaries passed",
  );
  const jobs = {
    name: "Jobs",
    cells: {
      A1: 2,
      A2: 10,
      A3: 4,
      A4: "=SUBTOTAL(9,A1:A3)",
      A5: "text",
      A6: "=1/0",
      A7: '="SUBTOTAL(9,A1:A2)"',
      B1: 6,
    },
  };
  const report88 = {
    name: "Report",
    cells: {
      ...Object.fromEntries(
        Array.from({ length: 11 }, (_, i) => [
          "A" + (i + 1),
          "=SUBTOTAL(" + (101 + i) + ",Jobs!A1:A5)",
        ]),
      ),
      B1: "=SUBTOTAL(9,Jobs!A1:A5)",
      B2: "=SUBTOTAL(109,Jobs!A2)",
      B3: "=SUBTOTAL(109,Jobs!A1:B5)",
      B4: "=SUBTOTAL(109,Jobs!A1:A3,Jobs!B1)",
      B5: "=SUBTOTAL(103,Jobs!A5:A7)",
      B6: "=SUBTOTAL(102,Jobs!A5:A7)",
      B7: "=SUBTOTAL(109,Jobs!A5:A7)",
      B8: "=SUBTOTAL(107,Jobs!A1:A2)",
      B9: "=SUBTOTAL(101,Jobs!A2)",
      B10: "=SUBTOTAL(112,Jobs!A1)",
      B11: "=SUBTOTAL(9,Jobs!A:A)",
    },
  };
  const visible = (s) => calc.run([s, report88])[1];
  assert.equal(visible(jobs)[8][0], 16);
  const hidden = { ...jobs, rowSettings: { 2: { hidden: true } } };
  const byMode = visible(hidden);
  [3, 2, 3, 4, 2, 8, Math.sqrt(2), 1, 6, 2, 1].forEach((result, i) =>
    assert.ok(Math.abs(byMode[i][0] - result) < 1e-8, "mode " + (101 + i)),
  );
  assert.deepEqual(
    byMode.map((row) => row[1]),
    [
      16,
      0,
      12,
      12,
      3,
      0,
      "#DIV/0!",
      "#DIV/0!",
      "#DIV/0!",
      "#VALUE!",
      "#DIV/0!",
    ],
  );
  const partial = visible({ ...hidden, filteredRows: new Set([2, 5]) });
  assert.equal(partial[0][1], 12);
  assert.equal(partial[8][0], 2);
  assert.equal(partial[10][1], 12);
  assert.equal(visible(jobs)[8][0], 16);
  console.log(
    "SUBTOTAL visibility, nested totals, direct references, errors and all 11 statistics passed",
  );
  const { applyFilter, writeFilter } = await server.ssrLoadModule(
    "/src/worksheetFilter.ts",
  );
  const entries = [null, -3, -1, -1, 0, 5, "100", undefined];
  const ranked = (
    kind,
    amount = 2,
    percent = false,
    cutoff = undefined,
    importing = false,
  ) =>
    applyFilter(
      {},
      "A1:A8",
      [{ col: 0, ranking: { kind, amount, percent, cutoff } }],
      (y) => entries[y],
      importing,
    );
  const included = (state) =>
    entries.slice(1).filter((v, i) => !state.rowSettings[i + 2]?.filtered);
  assert.deepEqual(included(ranked("bottom")), [-3, -1, -1]);
  assert.deepEqual(included(ranked("top", 1, true)), [5]);
  assert.deepEqual(included(ranked("top", 100, true)), [-3, -1, -1, 0, 5]);
  assert.deepEqual(included(ranked("aboveAverage")), [5]);
  assert.deepEqual(included(ranked("belowAverage")), [-3, -1, -1]);
  assert.deepEqual(included(ranked("top", 2, false, 5, true)), [5]);
  assert.deepEqual(included(ranked("top", 2, false, 5, false)), [0, 5]);
  assert.throws(() => ranked("top", 101, true));
  assert.throws(() => ranked("bottom", 0));
  assert.match(
    writeFilter(
      '<autoFilter ref="A1:A8"/>',
      ranked("aboveAverage").filterRules,
    ),
    /<dynamicFilter type="aboveAverage" val="0"/,
  );
  console.log(
    "Rank cutoffs, negatives, nonnumeric exclusions, tied boundaries and cached criteria passed",
  );
  const { rankCutoff } = await server.ssrLoadModule("/src/worksheetFilter.ts");
  const mean = (xs) => rankCutoff({ kind: "aboveAverage" }, xs);
  assert.equal(mean([3, 4, 5]), 4);
  assert.equal(mean([0.1, 0.1, 0.1]), 0.1);
  assert.equal(mean([1e308, 1.5e308]), 1.25e308);
  calc.dispose();
} finally {
  await server.close();
}
