import assert from "node:assert/strict";
export function worksheetCases(run) {
  const a = 'Range("A1:A3")',
    b = 'Range("B1:B3")',
    m = 'Range("A1:B3")',
    day = "DateSerial(2025,1,6)";
  const cases = {
    VLookup: ["2," + m + ",2,False", 20],
    HLookup: ["10," + m + ",3,False", 30],
    XLookup: ["3," + a + "," + b, 30],
    Lookup: ["2," + a + "," + b, 20],
    Index: [m + ",2,2", 20],
    Match: ["3," + a + ",0", 3],
    XMatch: ["3," + a, 3],
    CountIf: [a + ',">1"', 2],
    CountIfs: [a + ',">1",' + b + ',"<30"', 1],
    CountBlank: ['Range("A1:A4")', 1],
    SumIf: [a + ',">1",' + b, 50],
    SumIfs: [b + "," + a + ',">1"', 50],
    SumProduct: [a + "," + b, 140],
    AverageIf: [a + ',">1",' + b, 25],
    AverageIfs: [b + "," + a + ',">1"', 25],
    MaxIfs: [b + "," + a + ',">1"', 30],
    MinIfs: [b + "," + a + ',">1"', 20],
    Round: ["1.25,1", 1.3],
    RoundDown: ["-2.8,0", -2],
    RoundUp: ["2.1,0", 3],
    MRound: ["11,5", 10],
    Ceiling: ["11,5", 15],
    Ceiling_Math: ["-11,5", -10],
    Floor: ["11,5", 10],
    Floor_Math: ["-11,5", -15],
    Power: ["3,2", 9],
    Sqrt: ["25", 5],
    Pi: ["", Math.PI],
    Log10: ["100", 2],
    Small: [b + ",2", 20],
    Large: [b + ",1", 30],
    Rank: ["10," + b, 3],
    Rank_Eq: ["10," + b, 3],
    Rank_Avg: ["10," + b, 3],
    StDev: [a, 1],
    StDev_S: [a, 1],
    StDev_P: [a, Math.sqrt(2 / 3)],
    Var: [a, 1],
    Var_S: [a, 1],
    Var_P: [a, 2 / 3],
    Percentile: [a + ",0.25", 1.5],
    Percentile_Inc: [a + ",0.25", 1.5],
    Percentile_Exc: [a + ",0.25", 1],
    Quartile: [a + ",1", 1.5],
    Quartile_Inc: [a + ",1", 1.5],
    Quartile_Exc: [a + ",1", 1],
    Trim: ['"  one   two  "', "one two"],
    Clean: ['"hello"', "hello"],
    Proper: ['"hello"', "Hello"],
    Text: ['12.5,"0.00"', "12.50"],
    Exact: ['"Aa","aa"', false],
    Days: [day + "+5," + day, 5],
    Days360: [day + ",DateSerial(2025,2,6)", 30],
    EDate: [day + ",1", 45694],
    EoMonth: [day + ",0", 45688],
    Weekday: [day + ",2", 1],
    WeekNum: [day + ",2", 2],
    NetworkDays: [day + "," + day + "+6", 5],
    NetworkDays_Intl: [day + "," + day + "+6,1", 5],
    Workday: [day + ",5", 45670],
    Workday_Intl: [day + ",5,1", 45670],
    Pmt: ["0,10,100", -10],
    PV: ["0,10,-10", 100],
    FV: ["0,10,-10", 100],
    NPV: ["0," + b, 60],
    IRR: ["Array(-100,110)", 0.1],
    Rate: ["1,0,-100,110", 0.1],
    Nper: ["0,-10,100", 10],
    IPmt: ["0.1,1,1,100", -10],
    PPmt: ["0.1,1,1,100", -100],
  };
  const lines = [
    'Range("A1:A3").Value = Application.Transpose(Array(1,2,3))',
    'Range("B1:B3").Value = Application.Transpose(Array(10,20,30))',
  ];
  for (const [i, [name, [args]]] of Object.entries(cases).entries())
    lines.push(
      'Range("D' +
        (i + 1) +
        '").Value = WorksheetFunction.' +
        name +
        "(" +
        args +
        ")",
    );
  const results = run(lines.join("\n"));
  for (const [i, [name, [, expected]]] of Object.entries(cases).entries()) {
    const actual = results["D" + (i + 1)];
    if (typeof expected === "number")
      assert.ok(
        typeof actual === "number" && Math.abs(actual - expected) < 1e-8,
        name + " received " + actual + " expected " + expected,
      );
    else assert.equal(actual, expected, name);
  }
  console.log(
    Object.keys(cases).length +
      " worksheet functions and Transpose passed VBA calls",
  );
}
