import { createServer } from "vite";
import assert from "node:assert/strict";
const server = await createServer({
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  appType: "custom",
});
try {
  const { calculator } = await server.ssrLoadModule("/src/engine.ts");
  const calc = calculator();
  const cells = {
    A1: "North",
    A2: "Northeast",
    A3: "West",
    A4: "N*",
    A5: "N?",
    A6: "N~",
    B1: 4,
    B2: 8,
    B3: 10,
    B4: 12,
    B5: 14,
    B6: 20,
    C1: 60,
    C2: 50,
    C3: 40,
    C4: 30,
    C5: 20,
    C6: 10,
    E1: '=XLOOKUP("West",A1:A6,B1:C6)',
    E2: "=XLOOKUP(8,B1:B6,A1:C6)",
    I1: "=XLOOKUP(4,B1:C1,B2:C5)",
    E4: "=SORT(B1:C3,2,-1,TRUE)",
    E8: "=SORT(A1:C3,2,-1,FALSE)",
    E12: "=SORT(A1:B3,2,-1)",
    E16: "=SORT(B1:C3,4,1,TRUE)",
  };
  const matches = [
    ['"nor*",A1:A6,2', 1],
    ['"NOR*",A1:A6,2,-1', 2],
    ['"n~*",A1:A6,2', 4],
    ['"n~?",A1:A6,2', 5],
    ['"n~~",A1:A6,2', 6],
    ['"n?",A1:A6,2,-1', 6],
    ['"North*",A1:A6,0', "#N/A"],
    ['"n*",A1:A6,0', 4],
    ['"n*",A1:A6,2,2', "#VALUE!"],
    ['"*",B1:B6,2', "#N/A"],
    ['"Nor??",A1:A6,2', 1],
    ["9,B1:B6,-1,2", 2],
    ["9,B1:B6,1,2", 3],
    ["8,B1:B6,0,2", 2],
    ["25,C1:C6,-1,-2", 5],
    ["25,C1:C6,1,-2", 4],
    ["50,C1:C6,0,-2", 2],
    ["1,B1:B6,-1,2", "#N/A"],
    ["70,C1:C6,1,-2", "#N/A"],
    ["4,B1:C1,0", 1],
    ["4,B1:C2,0", "#VALUE!"],
  ];
  matches.forEach(
    ([args], i) => (cells["K" + (i + 1)] = "=XMATCH(" + args + ")"),
  );
  const run = (source) => calc.run([{ name: "Inventory", cells: source }])[0];
  const output = run(cells);
  const checks = matches.map(([args, want], i) => [
    args,
    output[i]?.[10],
    want,
  ]);
  for (const [key, want] of Object.entries({
    E1: 10,
    F1: 40,
    E2: "Northeast",
    G2: 50,
    I1: 8,
    I4: 14,
    E4: 60,
    F4: 4,
    E6: 40,
    F6: 10,
    E8: "West",
    G10: 60,
    E12: "West",
    E16: "#VALUE!",
  })) {
    checks.push([
      key,
      output[Number(key.slice(1)) - 1]?.[key.charCodeAt(0) - 65],
      want,
    ]);
  }
  for (const [key, want] of Object.entries({
    E1: "E1:F1",
    E2: "E2:G2",
    I1: "I1:I4",
    E4: "E4:F6",
  }))
    checks.push([key + " ref", calc.arrays()[0][key], want]);
  const refreshed = run({ ...cells, B3: 11, C3: 41 });
  checks.push(
    ["edited lookup", refreshed[0][4], 11],
    ["edited spill", refreshed[0][5], 41],
    ["edited sort", refreshed[5][4], 41],
  );
  calc.dispose();
  const failed = checks.filter(([, actual, want]) => actual !== want);
  console.log(
    "Lookup and sort checks",
    checks.length - failed.length,
    "of",
    checks.length,
  );
  assert.deepEqual(failed, []);
} finally {
  await server.close();
}
