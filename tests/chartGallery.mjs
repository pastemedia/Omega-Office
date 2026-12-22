import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

export async function chartGallery(p, dir) {
  const file = path.join(dir, "Chart gallery.omega");
  fs.writeFileSync(
    file,
    JSON.stringify({
      type: 1,
      name: "Chart gallery",
      data: [
        {
          name: "Sales",
          widths: [14, 14, 14],
          styles: {},
          chart: "",
          cells: {
            A1: "Item",
            B1: "Sales",
            C1: "Units",
            A2: "Pen",
            B2: 20,
            C2: 5,
            A3: "Book",
            B3: 60,
            C3: 8,
            A4: "Paper",
            B4: 15,
            C4: 2,
          },
          visuals: [
            {
              kind: "Column",
              ref: "A1:C4",
              title: "",
              left: 40,
              top: 80,
              w: 420,
              h: 300,
            },
          ],
        },
      ],
    }),
  );
  await p.locator("main>input").setInputFiles(file);
  const plot = p.locator(".graphic");
  await plot.locator("canvas").first().waitFor();
  const id = await plot.getAttribute("_echarts_instance_");
  assert.ok(id);
  await p.getByTitle("Chart settings").click();
  const picker = p.locator(".plotConfig select");
  const kinds = await picker.locator("option").allTextContents();
  assert.equal(kinds.length, 25);
  const paint = () =>
    plot
      .locator("canvas")
      .first()
      .evaluate((c) => c.toDataURL());
  let last = await paint();
  for (const kind of kinds.slice(1)) {
    await picker.selectOption({ label: kind });
    await p.waitForFunction(
      (prior) =>
        document.querySelector(".graphic canvas")?.toDataURL() !== prior,
      last,
    );
    last = await paint();
    assert.equal(await plot.getAttribute("_echarts_instance_"), id, kind);
  }
  await p.getByTitle("Remove chart").click();
  await plot.waitFor({ state: "detached" });
  await p.getByTitle("Home", { exact: true }).click();
  console.log("All 25 chart types rendered with one chart instance");
}
