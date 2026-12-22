import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
export async function sheetHistory(p, dir, measure = false) {
  const cells = { B1: "=SUM(A1:A25000)" };
  for (let i = 1; i <= 25000; i++) cells["A" + i] = i;
  const sheet = (name, cells) => ({
    name,
    cells,
    styles: {},
    widths: [14, 20],
    chart: "",
  });
  const file = path.join(dir, "Large edit history.omega");
  fs.writeFileSync(
    file,
    JSON.stringify({
      type: 1,
      name: "Large edit history",
      data: [sheet("Overview", { A1: "Control" }), sheet("Ledger", cells)],
    }),
  );
  await p.locator("main>input").setInputFiles(file);
  await p.locator(".sheetTabs").getByText("Ledger", { exact: true }).click();
  const label = (k) => p.getByLabel(k, { exact: true });
  const title = (k) => p.getByTitle(k, { exact: true }).first().click();
  const total = (25000 * 25001) / 2;
  const check = async (n) =>
    assert.equal(
      (await label("B1").inputValue()).replaceAll(",", ""),
      String(total - 1 + n),
    );
  await check(1);
  const heap = async () =>
    p.evaluate(async () => {
      await new Promise((r) => setTimeout(r, 450));
      window.gc();
      window.gc();
      return performance.memory.usedJSHeapSize;
    });
  async function edit(n) {
    await label("A1").fill(String(n));
    await label("A1").blur();
    await check(n);
  }
  await edit(2);
  const before = measure ? await heap() : 0;
  const times = [];
  for (let i = 3; i <= (measure ? 42 : 5); i++) {
    const t = performance.now();
    await edit(i);
    times.push(performance.now() - t);
  }
  if (measure) {
    const after = await heap();
    times.sort((a, b) => a - b);
    console.log(
      JSON.stringify({
        before,
        after,
        heapGrowthMiB: (after - before) / 1048576,
        medianMs: (times[19] + times[20]) / 2,
        p95Ms: times[37],
      }),
    );
    return;
  }
  await title("Undo");
  await check(4);
  await title("Undo");
  await check(3);
  await title("Redo");
  await check(4);
  await edit(8);
  assert.ok(await p.getByTitle("Redo", { exact: true }).first().isDisabled());
  await title("Undo");
  await check(4);
  await p.locator(".sheetTabs").getByText("Overview", { exact: true }).click();
  assert.equal(await label("A1").inputValue(), "Control");
  await title("Home");
  console.log(
    "25,000-row ledger, repeated edits, dependent sum, sheet selection, undo, redo and branching passed",
  );
}
