import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
export async function morphSlides(p, dir, native) {
  const open = (f) => p.locator("main>input").setInputFiles(f);
  const tab = (name) =>
    p.locator(".prNav nav").getByText(name, { exact: true }).click();
  const tool = (name) =>
    p.locator(".prBand").getByTitle(name, { exact: true }).click();
  const label = (t) => p.getByLabel(t, { exact: true });
  const home = () => p.getByTitle("Home", { exact: true }).click();
  const rail = p.locator(".prStudio .rail button");
  const modes = ["byObject", "byWord", "byChar"];
  const titles = [
    "Paper and Ink",
    "Paper and Ink",
    "Ink and Paper",
    "Print and pack",
  ];
  const slides = titles.map((title, i) => {
    const ink = "#142e42",
      bg = i % 2 ? "#f1ebde" : "#f7f5ee";
    const box = (name, x, y, w, h, color) => ({
      objectName: "!!" + name,
      x,
      y,
      w,
      h,
      color,
      shape: true,
      text: "",
      size: 16,
    });
    const text = (name, x, y, w, size, text, color = ink) => ({
      objectName: "!!" + name,
      x,
      y,
      w,
      h: size * 1.3,
      size,
      text,
      font: "Arial",
      color,
    });
    const shapes = [
      box(
        "press",
        i ? 630 : 96,
        i ? 136 : 365,
        i ? 215 : 65,
        i ? 215 : 65,
        "#007a74",
      ),
      box("proof", i ? 735 : 196, i ? 266 : 365, 105, 105, "#ef8244"),
    ];
    return {
      bg,
      transition: i ? "Morph" : "None",
      transitionOption: modes[i - 1],
      speed: 2.2,
      items: [
        ...(i ? shapes.reverse() : shapes),
        text(
          "label",
          72,
          55,
          820,
          17,
          "OMEGA   /   PRINT STUDIO                                               0" +
            (i + 1) +
            "     —     04",
          "#007a74",
        ),
        text("headline", i ? 68 : 92, i ? 187 : 152, 790, i ? 57 : 78, title),
        text(
          "caption",
          73,
          465,
          825,
          19,
          [
            "A study in motion",
            "01     Objects change size and position",
            "02     Words change places",
            "03     Characters form a new line",
          ][i],
        ),
      ],
    };
  });
  const input = path.join(dir, "Press.omega");
  fs.writeFileSync(
    input,
    JSON.stringify({ type: 2, name: "Press motion", data: slides }),
  );
  await open(input);
  await p.locator(".slides .item").first().click();
  await tab("Review");
  assert.equal(await label("Object name").inputValue(), "!!press");
  await label("Object name").fill("!!temporary");
  await label("Object name").fill("!!press");
  await tab("Transitions");
  await rail.nth(1).click();
  await tool("Fade");
  await tool("Morph");
  assert.equal(await label("Effect options").inputValue(), "byObject");
  await rail.nth(2).click();
  await label("Effect options").selectOption("byWord");
  await label("Project name").fill("Press motion");
  await tab("File");
  const dl = native ? null : p.waitForEvent("download");
  await tool("PPTX");
  const file = path.join(dir, "Press motion.pptx");
  if (dl) await (await dl).saveAs(file);
  for (let i = 0; i < 100 && !fs.existsSync(file); i++) await delay(100);
  const z = await JSZip.loadAsync(fs.readFileSync(file));
  await home();
  await open(file);
  await p.locator(".slides .item").first().click();
  await tab("Review");
  assert.equal(await label("Object name").inputValue(), "!!press");
  await tab("Transitions");
  const slide = p.locator(".present .slide");
  for (const [i, mode] of modes.entries()) {
    const xml = await z
      .file("ppt/slides/slide" + (i + 2) + ".xml")
      .async("string");
    assert.ok(
      xml.includes('Requires="p159"') &&
        xml.includes('<p159:morph option="' + mode + '"/>') &&
        xml.includes('p14:dur="2200"') &&
        xml.includes('name="!!press"') &&
        /<mc:Fallback>.*<p:fade/.test(xml),
      mode,
    );
    await rail.nth(i + 1).click();
    assert.equal(await label("Transition").inputValue(), "Morph");
    assert.equal(await label("Effect options").inputValue(), mode);
    await tool("Preview");
    await slide.waitFor();
    const info = await slide.evaluate((el) => {
      const items = el.querySelectorAll(".item");
      const paths = Array.from(items, (n) =>
        n
          .getAnimations()
          .flatMap((a) => a.effect.getKeyframes())
          .map((f) => f.left)
          .filter(Boolean),
      );
      const words = Array.from(
        el.querySelectorAll(".prOldItem span"),
        (n) => n.textContent,
      );
      return {
        paths,
        words,
        duration: el.getAnimations()[0]?.effect.getTiming().duration,
      };
    });
    assert.equal(info.duration, 2200);
    if (!i) {
      assert.ok(
        Math.abs(parseFloat(info.paths[1][0]) - 10) < 0.01,
        JSON.stringify(info.paths),
      );
      assert.ok(Math.abs(parseFloat(info.paths[1][1]) - 65.625) < 0.01);
    } else if (i === 1)
      assert.ok(info.words.includes("Paper"), JSON.stringify(info.words));
    else {
      assert.ok(info.words.includes("P") && !info.words.includes("Print"));
      await p.waitForFunction(
        () =>
          document.querySelector(".present .slide") &&
          !document.querySelector(".present .slide .prOldItem"),
      );
    }
    await p.keyboard.press("Escape");
  }
  try {
    await p.emulateMedia({ reducedMotion: "reduce" });
    await tool("Preview");
    assert.equal(
      await slide.evaluate((el) => el.getAnimations({ subtree: true }).length),
      0,
    );
    await p.keyboard.press("Escape");
  } finally {
    await p.emulateMedia({ reducedMotion: "no-preference" });
  }
  await home();
  console.log(
    "Native Morph options, fallback, reordered named objects, words, characters, cleanup and reduced motion passed",
  );
}
