import { createServer } from "vite";
import assert from "node:assert/strict";
const server = await createServer({
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  appType: "custom",
});
try {
  const { report } = await server.ssrLoadModule("/src/daxReport.ts");
  const run = (rows, measures, opts = {}) =>
    report([{ name: "Sales" }], [[["Day", "Area", "Amount"], ...rows]], {
      source: "Sales",
      ref: "A1:C" + (rows.length + 1),
      group: 0,
      measures,
      ...opts,
    });
  const sample = [
    ["2008-01-01", "A", -10000],
    ["2008-03-01", "A", 2750],
    ["2008-10-30", "A", 4250],
    ["2009-02-15", "A", 3250],
    ["2009-04-01", "A", 2750],
  ];
  const calc = (expr, rows = sample) =>
    run(rows, "Answer = " + expr, { group: 1 })[1][1];
  function near(a, b, tol = 1e-7) {
    assert.ok(typeof a === "number" && Math.abs(a - b) < tol, a + " vs " + b);
  }
  const irr = "XIRR(Sales,[Amount],[Day])",
    npv = "XNPV(Sales,[Amount],[Day],0.09)";
  near(calc(irr), 0.373362535);
  near(calc(npv), 2086.647602, 0.0001);
  near(calc(npv, [...sample].reverse()), calc(npv));
  near(calc("XNPV(Sales,[Amount],[Day]," + irr + ")"), 0);
  near(calc("XIRR(Sales,[Amount]*2,[Day],0.2,1/0)"), calc(irr));
  const split = [
    [45000, "B", -100],
    [45365, "B", 40],
    [45365, "B", 50],
  ];
  near(calc(irr, split), -0.1);
  near(calc("XIRR(Sales,[Amount],[Day],,-7)", split.slice(1)), -7);
  near(
    calc("XIRR(Sales,[Amount],[Day],,-7)", [
      [45000, "B", -10],
      [45000, "B", 10],
      [45365, "B", 5],
    ]),
    -7,
  );
  near(calc("XNPV(FILTER(Sales,[Amount]>0),[Amount],[Day],0)", split), 90);
  near(calc("NOMINAL(EFFECT(0.12,12),12)"), 0.12);
  near(calc("NPER(0,-100,1200)"), 12);
  near(calc("PPMT(0,2,12,1200)"), -100);
  for (const type of [0, 1]) {
    const rate = 0.01,
      count = 36,
      pv = 5000;
    const pmt = (-pv * rate) / (1 - (1 + rate) ** -count) / (1 + rate * type);
    near(calc("NPER(0.01," + pmt + ",5000,," + type + ")"), count);
    let balance = pv,
      ip = 0,
      pp = 0;
    for (let period = 1; period <= count; period++) {
      const interest = type && period === 1 ? 0 : -balance * rate;
      const principal = pmt - interest;
      balance += principal;
      if (period >= 4 && period <= 27) {
        ip += interest;
        pp += principal;
      }
      if ([1, 5, 36].includes(period)) {
        const suffix = "(0.01," + period + ",36,5000,," + type + ")";
        near(calc("IPMT" + suffix), interest);
        near(calc("PPMT" + suffix), principal);
      }
    }
    near(calc("CUMPRINC(0.01,36,5000,4,27," + type + ")"), pp);
    near(calc("CUMIPMT(0.01,36,5000,4,27," + type + ")"), ip);
    near(calc("CUMPRINC(0.01,36,5000,1,36," + type + ")"), -pv);
  }
  for (const bad of [
    "CUMIPMT(0,10,100,2,5,1)",
    "PPMT(0.1,0,12,100)",
    "IPMT(0.05,2,12,100,0,2)",
    "EFFECT(0.05,0)",
    "NPER(0,0,100)",
    "XNPV(Sales,[Amount],[Day],-1)",
    "XIRR(Sales,ABS([Amount]),[Day])",
  ])
    assert.throws(() => calc(bad), undefined, bad);
  console.log(
    "DAX XIRR, XNPV, annual rates and five loan measures passed independent repayment schedules",
  );
} finally {
  await server.close();
}
