import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { setTimeout as delay } from "node:timers/promises";
export async function rehearsal(p, dir, native) {
  const file = path.join(dir, "Rehearsal.omega"),
    out = path.join(dir, "Rehearsal.pptx");
  const data = ["Opening", "Appendix", "Closing"].map((text, i) => ({
    bg: "#16395b",
    advanceSeconds: i === 1 ? 13 : 0,
    items: [
      { text, x: 80, y: 120, w: 760, h: 100, color: "#ffffff", size: 50 },
    ],
  }));
  fs.writeFileSync(file, JSON.stringify({ name: "Rehearsal", type: 2, data }));
  const open = (f) => p.locator("main>input").setInputFiles(f);
  const tab = (t) =>
    p.locator(".prNav nav").getByText(t, { exact: true }).click();
  const run = (t) =>
    p.locator(".prBand").getByTitle(t, { exact: true }).click();
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const slides = p.locator(".prStudio .rail button");
  const home = () => p.getByTitle("Home", { exact: true }).click();
  const current = (t) =>
    p.locator(".present .item").filter({ hasText: t }).waitFor();
  await open(file);
  await slides.nth(1).click();
  await tab("Slide Show");
  await run("Hide slide");
  await slides.nth(1).locator("small").waitFor();
  await run("Rehearse");
  await current("Opening");
  await click("Pause timer");
  const timer = p.locator(".practiceControls output");
  const frozen = await timer.innerText();
  await delay(300);
  assert.equal(await timer.innerText(), frozen);
  await click("Resume timer");
  await click("Next");
  await current("Closing");
  await click("Next");
  await click("Discard");
  await tab("Transitions");
  const seconds = p.getByLabel("Advance after seconds", { exact: true });
  assert.equal(Number(await seconds.inputValue()), 13);
  await slides.nth(0).click();
  assert.equal(Number(await seconds.inputValue()), 0);
  await tab("Slide Show");
  await run("Rehearse");
  await current("Opening");
  await click("Retry slide");
  await delay(350);
  await p.keyboard.press("ArrowRight");
  await current("Closing");
  await delay(250);
  await click("Next");
  const times = await p.locator(".reviewTimes b").allTextContents();
  assert.equal(times.length, 2);
  await click("Save timings");
  await run("From beginning");
  await p.locator(".present").waitFor();
  await p.locator(".present").waitFor({ state: "detached", timeout: 6000 });
  await run("Use timings");
  await run("From beginning");
  await current("Opening");
  await p.keyboard.press("ArrowRight");
  await current("Closing");
  await p.keyboard.press("ArrowLeft");
  await current("Opening");
  await p.keyboard.press("Escape");
  await p.locator(".present").waitFor({ state: "detached" });
  await p.getByLabel("Project name", { exact: true }).fill("Rehearsal");
  const dl = native ? null : p.waitForEvent("download");
  await click("Export");
  await click("PPTX");
  if (dl) await (await dl).saveAs(out);
  for (let i = 0; i < 100 && !fs.existsSync(out); i++) await delay(100);
  const zip = await JSZip.loadAsync(fs.readFileSync(out));
  const expected = [parseFloat(times[0]), 13, parseFloat(times[1])];
  for (const [i, seconds] of expected.entries()) {
    const xml = await zip
      .file("ppt/slides/slide" + (i + 1) + ".xml")
      .async("string");
    assert.equal(/<p:sld\b[^>]*show="0"/.test(xml), i === 1);
    assert.equal(
      Number(xml.match(/advTm="(\d+)"/)?.[1]),
      Math.round(seconds * 1000),
    );
  }
  await home();
  await open(out);
  await p.getByTitle("Hidden slide 2", { exact: true }).waitFor();
  await tab("Transitions");
  for (const [i, value] of expected.entries()) {
    await slides.nth(i).click();
    assert.equal(Number(await seconds.inputValue()), value);
  }
  await tab("Slide Show");
  await run("Rehearse");
  await current("Opening");
  await p.keyboard.press("Escape");
  await slides.nth(1).click();
  await run("Unhide slide");
  assert.equal(await p.locator("[data-hidden-slide]").count(), 0);
  await home();
  console.log(
    "Rehearsal pause, retry, discard, hidden slide navigation and native PPTX timing round trip passed",
  );
}
