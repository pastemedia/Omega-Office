import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { preview } from "vite";
import { chromium } from "playwright-core";
import fs from "node:fs";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "slides-"));
console.log(dir);
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
});
const p = await browser.newPage({ viewport: { width: 1440, height: 920 } });
p.setDefaultTimeout(10000);
p.on("pageerror", console.log);
try {
  await p.goto(server.resolvedUrls.local[0]);
  await p.getByText("Field Notes", { exact: true }).first().waitFor();
  await p.getByText("Studio Portfolio", { exact: true }).first().click();
  const tab = (name) =>
    p.locator(".prNav nav").getByText(name, { exact: true }).click();
  const tool = (name) =>
    p.locator(".prBand").getByTitle(name, { exact: true }).click();
  const first = p.locator(".slides .item").first();
  const verify = async () => {
    await first.waitFor();
    assert.deepEqual(
      await first.evaluate((el) => {
        const s = getComputedStyle(el);
        return [
          s.fontFamily,
          s.fontWeight,
          s.fontStyle,
          s.textDecorationLine,
          s.textAlign,
        ];
      }),
      ["Georgia", "400", "italic", "underline", "center"],
    );
  };
  await first.click();
  await p.getByLabel("Slide font", { exact: true }).selectOption("Georgia");
  for (const x of ["Italic", "Underline", "Bold", "Text center"]) await tool(x);
  await verify();
  await p.getByLabel("New slide layout").selectOption("Two columns");
  assert.equal(await p.locator(".slides .item").count(), 3);
  assert.equal(
    await first.evaluate((el) => getComputedStyle(el).color),
    "rgb(16, 24, 39)",
  );
  await tab("View");
  await tool("Slide sorter");
  await p.locator(".prSorter .rail button").first().click();
  await verify();
  await tab("Transitions");
  for (const effect of [
    "Random Bars",
    "Checkerboard",
    "Comb",
    "Dissolve",
    "Strips",
    "Uncover",
    "Newsflash",
    "Wedge",
    "Random",
  ]) {
    await tool(effect);
    await tool("Preview");
    const slide = p.locator(".present .slide");
    const actual = await slide.getAttribute("data-transition");
    if (effect === "Random") assert.notEqual(actual, "Random");
    else assert.equal(actual, effect);
    const frames = await slide.evaluate((el) =>
      el.getAnimations().map((a) => a.effect.getKeyframes().length),
    );
    assert.ok(frames.length, effect);
    if (
      ["Random Bars", "Checkerboard", "Comb", "Dissolve", "Strips"].includes(
        effect,
      )
    )
      assert.ok(frames.includes(21));
    await p.keyboard.press("Escape");
  }
  for (const effect of ["Box", "Plus", "Cover", "Wheel"]) {
    await tool(effect);
    await tool("Preview");
    const slide = p.locator(".present .slide");
    assert.equal(await slide.getAttribute("data-transition"), effect);
    assert.equal(
      await slide.evaluate((el) => getComputedStyle(el).animationName),
      "pr" + effect,
    );
    await p.keyboard.press("Escape");
  }
  for (const [name, value] of [
    ["Push", "d"],
    ["Wipe", "u"],
    ["Cover", "rd"],
    ["Uncover", "ld"],
    ["Box", "in"],
    ["Split", "horz-in"],
    ["Blinds", "horz"],
    ["Comb", "vert"],
    ["Zoom", "out"],
    ["Wheel", "8"],
  ]) {
    await tool(name);
    await p.getByLabel("Effect options").selectOption(value);
    await tool("Preview");
    const slide = p.locator(".present .slide");
    assert.equal(await slide.getAttribute("data-option"), value);
    const [motion, mask, travel, edge] = await slide.evaluate((el) => [
      el.getAnimations().length,
      getComputedStyle(el).maskImage,
      el.style.getPropertyValue("--travel"),
      el.style.getPropertyValue("--edge"),
    ]);
    assert.ok(motion, name);
    if (name === "Wheel") assert.match(mask, /repeating-conic-gradient/);
    if (name === "Push") assert.equal(travel, "translate(0%,-100%)");
    if (name === "Wipe") assert.equal(edge, "inset(100% 0% 0% 0%)");
    await p.keyboard.press("Escape");
  }
  await tab("File");
  const dl = p.waitForEvent("download");
  await tool("PPTX");
  const file = path.join(dir, "Ribbon.pptx");
  await (await dl).saveAs(file);
  await p.getByTitle("Home", { exact: true }).click();
  await p.locator("main>input").setInputFiles(file);
  await p.waitForFunction(
    () => document.querySelectorAll(".tabs>div").length === 2,
  );
  await verify();
  await tab("Transitions");
  assert.equal(await p.getByLabel("Effect options").inputValue(), "8");
  assert.equal(
    await p.getByLabel("Transition", { exact: true }).inputValue(),
    "Wheel",
  );
  await p.getByTitle("Home", { exact: true }).click();
  const entrances = [
    "Fade",
    "Rise",
    "Glide",
    "Arc",
    "Reveal",
    "Scale",
    "Spin",
    "Wipe up",
    "Wipe left",
    "Wipe down",
    "Split",
    "Split vertical",
    "Box",
    "Diamond",
    "Shape",
  ];
  const follow = [
    "Line path",
    "Arc path",
    "Fade out",
    "Shrink",
    "Fly out",
    "Pulse",
    "Tilt",
  ];
  const items = entrances.map((enter, i) => ({
    enter,
    after: follow[i % follow.length],
    cue: Math.floor(i / 3),
    delay: 0.25,
    duration: 0.8,
    hold: 0.45,
    afterDuration: 0.6,
    pathX: -120,
    pathY: 90,
    x: 30 + Math.floor(i / 5) * 310,
    y: 20 + (i % 5) * 100,
    w: 240,
    h: 55,
    size: 24,
    color: "#183050",
    text: enter,
  }));
  await p.locator("main>input").setInputFiles({
    name: "Sequence.omega",
    mimeType: "application/octet-stream",
    buffer: Buffer.from(
      JSON.stringify({
        name: "Sequence",
        type: 2,
        data: [{ bg: "#ffffff", items }],
      }),
    ),
  });
  await p.locator(".slides .item").last().waitFor();
  await tab("File");
  const animation = p.waitForEvent("download");
  await tool("PPTX");
  const deck = path.join(dir, "Animations.pptx");
  await (await animation).saveAs(deck);
  await p.getByTitle("Home", { exact: true }).click();
  await p.locator("main>input").setInputFiles(deck);
  await p.waitForFunction(
    () => document.querySelectorAll(".tabs>div").length === 4,
  );
  const field = (t) => p.getByLabel(t, { exact: true }).inputValue();
  for (const [i, item] of items.entries()) {
    await p.locator(".slides .item").nth(i).click();
    assert.equal(await field("Entrance"), item.enter);
    assert.equal(await field("After entrance"), item.after);
    assert.equal(await field("Click group"), String(item.cue));
    assert.equal(await field("Hold (s)"), "0.45");
    assert.equal(await field("Effect length (s)"), "0.6");
    if (i < 2) {
      assert.equal(await field("Move X (px)"), "-120");
      assert.equal(await field("Move Y (px)"), "90");
    }
  }
  console.log(
    "Fifteen entrances and seven after-effects round-tripped through PPTX",
  );
  console.log("Slides ribbon layout, sorter and PPTX formatting passed");
} finally {
  await browser.close();
  server.httpServer.close();
}
