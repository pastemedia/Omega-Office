import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
const effects = [
  ["Flash", "flash"],
  ["Reveal", "reveal", "r-1"],
  ["Flip", "flip", "r"],
  ["Switch", "switch", "r"],
  ["Gallery", "gallery", "l"],
  ["Cube", "prism", "u"],
  ["Doors", "doors", "vert"],
  ["Window", "window", "horz"],
  ["Ripple", "ripple", "rd"],
  ["Honeycomb", "honeycomb"],
  ["Glitter", "glitter", "d-hexagon"],
  ["Vortex", "vortex", "u"],
  ["Shred", "shred", "out-rectangle"],
  ["Pan", "pan", "d"],
  ["Ferris Wheel", "ferris", "r"],
  ["Conveyor", "conveyor", "l"],
  ["Fly Through", "flythrough", "out-1"],
  ["Warp", "warp", "out"],
  ["Reverse Wheel", "wheelReverse", "8"],
];
export async function modernTransitions(p, dir, native) {
  const open = (f) => p.locator("main>input").setInputFiles(f);
  const tab = (name) =>
    p.locator(".prNav nav").getByText(name, { exact: true }).click();
  const tool = (name) =>
    p.locator(".prBand").getByTitle(name, { exact: true }).click();
  const label = (t) => p.getByLabel(t, { exact: true });
  const home = () => p.getByTitle("Home", { exact: true }).click();
  const rail = p.locator(".prStudio .rail button");
  const slides = [["None"], ...effects].map(
    ([transition, , transitionOption], i) => {
      const [bg, color, accent] = [
        ["#102445", "#fff7e5", "#7df0cb"],
        ["#ffda99", "#142347", "#a93b29"],
        ["#006556", "#fffbed", "#fbdb94"],
        ["#ff937b", "#211638", "#54275b"],
      ][i % 4];
      const item = (y, size, text, ink = color) => ({
        x: 76,
        y,
        w: 806,
        h: size * 1.5,
        text,
        size,
        color: ink,
      });
      return {
        bg,
        transition,
        speed: 1.6,
        transitionOption,
        items: [
          item(62, 20, "OMEGA SLIDES     /     MOTION STUDY", accent),
          item(195, 78, i ? transition : "Motion study"),
          item(
            426,
            24,
            i
              ? String(i).padStart(2, "0") + "     /     19"
              : "19 transitions     •     Advance to begin",
            accent,
          ),
        ],
      };
    },
  );
  const input = path.join(dir, "Motion.omega");
  fs.writeFileSync(
    input,
    JSON.stringify({ type: 2, name: "Motion study", data: slides }),
  );
  await open(input);
  await tab("Transitions");
  const grid = p.locator(
    'section[aria-label="Transition to this slide"] > div',
  );
  const start = await grid.evaluate((el) => el.scrollTop);
  await tool("More transitions");
  assert.ok((await grid.evaluate((el) => el.scrollTop)) > start);
  await tool("Previous transitions");
  await rail.nth(6).click();
  await tool("Pan");
  await tool("Cube");
  await label("Effect options").selectOption("u");
  if (!native && process.env.OMEGA_CAPTURE)
    await p.screenshot({ path: "/tmp/gallery113.png" });
  await label("Project name").fill("Motion study");
  await tab("File");
  const dl = native ? null : p.waitForEvent("download");
  await tool("PPTX");
  const file = path.join(dir, "Motion study.pptx");
  if (dl) await (await dl).saveAs(file);
  for (let i = 0; i < 100 && !fs.existsSync(file); i++) await delay(100);
  const z = await JSZip.loadAsync(fs.readFileSync(file));
  await home();
  await open(file);
  await tab("Transitions");
  const slide = p.locator(".present .slide");
  for (const [i, [name, tag, value]] of effects.entries()) {
    const xml = await z
      .file("ppt/slides/slide" + (i + 2) + ".xml")
      .async("string");
    assert.ok(
      xml.includes("<p14:" + tag) &&
        xml.includes('p14:dur="1600"') &&
        /<mc:Fallback>.*<p:fade/.test(xml),
      name,
    );
    await rail.nth(i + 1).click();
    assert.equal(await label("Transition").inputValue(), name);
    if (value)
      assert.equal(await label("Effect options").inputValue(), value, name);
    await tool("Preview");
    assert.equal(await slide.getAttribute("data-transition"), name);
    const durations = await slide.evaluate((el) =>
      [el, el.parentElement.querySelector(".prOutgoing")].map(
        (face) => face?.getAnimations()[0]?.effect.getTiming().duration,
      ),
    );
    assert.deepEqual(durations, [1600, 1600], name);
    await p.keyboard.press("Escape");
  }
  try {
    await p.emulateMedia({ reducedMotion: "reduce" });
    await tool("Preview");
    assert.equal(await slide.evaluate((el) => el.getAnimations().length), 0);
    await p.keyboard.press("Escape");
  } finally {
    await p.emulateMedia({ reducedMotion: "no-preference" });
  }
  await home();
  console.log(
    "19 PowerPoint transitions, native options, fallback, two-slide playback and reduced motion passed",
  );
}
