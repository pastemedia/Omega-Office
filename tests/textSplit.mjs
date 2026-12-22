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
  const source = {
    name: "Orders",
    cells: {
      A1: "a;b;c|d;e",
      B1: '=TEXTSPLIT(A1,";","|")',
      B5: '=TEXTSPLIT("x|y",,"|")',
      B8: '=TEXTSPLIT("a,B;c",{",",";"})',
      B10: '=TEXTSPLIT("aXxb","x",,TRUE,1)',
      B12: '=TEXTSPLIT("a;;b",";")',
      B14: '=TEXTSPLIT("A,B!C",",","!",,,"-")',
      F1: '=D1&"!"',
      B17: '=COUNTA(TEXTSPLIT(A1,";"))',
      B18: '=TEXTSPLIT("a+b.c", {"+","."})',
      B19: '=TEXTSPLIT("abc","b",,FALSE,2)',
      B20: '=TEXTSPLIT("abc","")',
      B21: '=TEXTSPLIT(INDIRECT("A1"),";")',
    },
  };
  const data = calc.run([source])[0];
  assert.deepEqual(data[1].slice(1), ["d", "e", "#N/A"]);
  assert.equal(data[5][1], "y");
  assert.deepEqual(data[7].slice(1), ["a", "B", "c"]);
  assert.deepEqual(data[9].slice(1), ["a", "b"]);
  assert.deepEqual(data[11].slice(1), ["a", "", "b"]);
  assert.deepEqual(data[14].slice(1), ["C", "-"]);
  assert.equal(data[16][1], 4);
  assert.deepEqual(data[17].slice(1), ["a", "b", "c"]);
  assert.equal(data[18][1], "#VALUE!");
  assert.equal(data[19][1], "#VALUE!");
  assert.deepEqual(data[20].slice(1), ["a", "b", "c|d", "e"]);
  let sheet = source;
  function edit(k, v) {
    sheet = { ...sheet, cells: editedCells(sheet.cells, k, v) };
    return calc.run([sheet])[0];
  }
  assert.equal(edit("A1", "a;b")[0][5], "!");
  assert.equal(calc.arrays()[0].B1, "B1:C1");
  assert.equal(edit("D1", "existing")[0][3], "existing");
  const blocked = edit("A1", "a;b;c;d");
  assert.equal(blocked[0][1], "#SPILL!");
  assert.equal(blocked[0][3], "existing");
  assert.equal(edit("D1", "")[0][5], "c!");
  assert.equal(calc.arrays()[0].B1, "B1:E1");
  assert.equal(calc.run([source])[0][1][3], "#N/A");
  calc.dispose();
  console.log(
    "TEXTSPLIT modes, errors, literal separators, INDIRECT, blocked spill, growth and undo passed",
  );
} finally {
  await server.close();
}
