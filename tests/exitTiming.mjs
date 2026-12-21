import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import JSZip from "jszip";
export async function exitTiming(p, dir, native) {
  const file = path.join(dir, "Exits.omega"),
    out = path.join(dir, "Exits.pptx");
  const base = {
    x: 78,
    w: 810,
    h: 70,
    size: 42,
    color: "#f2f7ff",
    duration: 0.2,
    afterDuration: 0.25,
    hold: 0,
  };
  const items = [
    {
      ...base,
      y: 166,
      text: "01   Sketch the idea",
      after: "Fade out",
      afterCue: 1,
    },
    {
      ...base,
      y: 255,
      text: "02   Test a prototype",
      cue: 1,
      enter: "Fade",
      after: "Wipe out left",
    },
    {
      ...base,
      y: 344,
      text: "03   Launch the pilot",
      color: "#61edd0",
      startMode: "After Previous",
      enter: "Rise",
    },
    {
      ...base,
      y: 68,
      text: "DESIGN STUDIO     /     PROJECT PHASES",
      size: 20,
      color: "#89aed7",
    },
  ];
  const masks = [
    "Wipe out right",
    "Wipe out up",
    "Wipe out down",
    "Wipe out left",
    "Split out",
    "Split out vertical",
    "Circle out",
    "Diamond out",
    "Box out",
  ];
  const gallery = masks.map((after, i) => ({
    ...base,
    after,
    afterCue: 1,
    afterDuration: 0.7,
    hold: i * 0.12,
    text: after,
    x: 56 + (i % 3) * 292,
    y: 155 + Math.floor(i / 3) * 100,
    w: 278,
    size: 26,
    color: i % 2 ? "#61edd0" : "#f2f7ff",
  }));
  gallery.push({ ...items[3], text: "EXIT EFFECTS     /     CLICK TO PLAY" });
  fs.writeFileSync(
    file,
    JSON.stringify({
      name: "Exits",
      type: 2,
      data: [
        { bg: "#10223a", items },
        { bg: "#10223a", items: gallery },
      ],
    }),
  );
  const label = (name) => p.getByLabel(name, { exact: true });
  const home = () => p.getByTitle("Home", { exact: true }).click();
  const open = (name) => p.locator("main>input").setInputFiles(name);
  const objects = p.locator(".slides .item");
  const play = async () => {
    await p
      .locator(".prNav nav")
      .getByText("Animations", { exact: true })
      .click();
    await p.locator(".prBand").getByTitle("Preview", { exact: true }).click();
    const shown = p.locator(".present .item");
    await shown.first().waitFor();
    assert.equal(await shown.nth(1).isVisible(), false);
    const check = async (state) =>
      p.waitForFunction((expected) => {
        const [first, second, third] = [
          ...document.querySelectorAll(".present .item"),
        ].map((el) => getComputedStyle(el));
        return (
          first.opacity === (expected === 0 ? "1" : "0") &&
          (second.display === "none") === (expected === 0) &&
          second.clipPath.includes("100%") === (expected === 2) &&
          (third.display === "none") === (expected !== 2)
        );
      }, state);
    await check(0);
    let current = 0;
    for (const state of [1, 2, 1, 0, 1, 2]) {
      await p.keyboard.press(state > current ? "ArrowRight" : "ArrowLeft");
      current = state;
      await check(state);
    }
    await p.keyboard.press("Escape");
  };
  await open(file);
  await objects.nth(1).click();
  await label("Follow-up start").selectOption("2");
  await play();
  await label("Project name").fill("Exits");
  const dl = native ? null : p.waitForEvent("download");
  for (const name of ["Export", "PPTX"])
    await p.getByText(name, { exact: true }).first().click();
  if (dl) await (await dl).saveAs(out);
  for (let i = 0; i < 100 && !fs.existsSync(out); i++)
    await new Promise((r) => setTimeout(r, 100));
  const xml = await (
    await JSZip.loadAsync(fs.readFileSync(out))
  )
    .file("ppt/slides/slide1.xml")
    .async("string");
  assert.equal(xml.match(/nodeType="clickEffect"/g)?.length, 2);
  assert.equal(xml.match(/presetClass="exit"/g)?.length, 2);
  assert.match(xml, /transition="out" filter="wipe\(left\)"/);
  await home();
  await open(out);
  for (const [i, kind] of ["Fade out", "Wipe out left"].entries()) {
    await objects.nth(i).click();
    assert.equal(await label("After entrance").inputValue(), kind);
    assert.equal(await label("Follow-up start").inputValue(), String(i + 1));
    assert.equal(await label("Hold (s)").inputValue(), "0");
  }
  await play();
  await p.locator(".prStudio .rail button").nth(1).click();
  for (const [i, mask] of masks.entries()) {
    await objects.nth(i).click();
    assert.equal(await label("After entrance").inputValue(), mask);
    assert.equal(await label("Follow-up start").inputValue(), "1");
    assert.equal(
      Number(await label("Hold (s)").inputValue()),
      Math.round(i * 120) / 1000,
    );
  }
  await home();
  console.log(
    "Independent exits, linked starts, rewind and native PPTX timing passed",
  );
}
