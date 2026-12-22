import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

// Exercise the UI, the packaged encoder and the resulting audio and video.
// No network, external media or installed codec pack is required.
export async function videoOutput(p, dir, encoder) {
  const run = (...args) =>
    execFileSync(encoder, ["-v", "error", ...args], {
      timeout: 30000,
      windowsHide: true,
    });
  const src = await p.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 640;
    c.height = 360;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#ed2121";
    ctx.fillRect(0, 0, 320, 360);
    ctx.fillStyle = "#2156ed";
    ctx.fillRect(320, 0, 320, 360);
    return c.toDataURL();
  });
  const cancelled = path.join(dir, "Cancelled.mp4");
  fs.writeFileSync(cancelled, "existing video");
  const staged = () => fs.readdirSync(process.env.OMEGA_TEST_TEMP || (process.platform === "win32" ? process.env.TEMP : dir))
    .filter(n => /^omega-[a-zA-Z0-9]{6}$/.test(n)).sort();
  const before = staged();
  assert.equal(await p.evaluate(async () => {
    if (!await window.office.begin("Cancelled", null, 1, null, 1, 0, null, 2))
      throw Error("Could not start cancellation check");
    await window.office.frame(new Uint8Array([1, 2]));
    return window.office.end(true);
  }), false);
  assert.equal(fs.readFileSync(cancelled, "utf8"), "existing video");
  assert.deepEqual(staged(), before);
  const name = "Motion check";
  const file = path.join(dir, name + ".omega");
  fs.writeFileSync(
    file,
    JSON.stringify({
      type: 3,
      name,
      data: {
        ratio: "16:9",
        scenes: [
          {
            src,
            caption: "",
            duration: 1,
            motion: "Static",
            frames: [
              [0.5, 0.5, 1],
              [0.5, 0.5, 1],
            ],
            transition: "Dissolve",
            smooth: true,
          },
        ],
      },
    }),
  );
  const music = path.join(dir, "Check tone.wav");
  run("-f", "lavfi", "-i", "sine=frequency=440:duration=0.25", music);
  await p.locator("main>input").setInputFiles(file);
  await p.getByLabel("Motion", { exact: true }).selectOption("Pan right");
  await p.locator('input[accept=".wav,.mp3"]').first().setInputFiles(music);
  await p.getByTitle("Remove music").waitFor();
  await p.locator(".tools select").last().selectOption("720");
  if (await p.locator(".toast").isVisible()) await p.locator(".toast").click();
  await p.getByText("Export MP4", { exact: true }).click();
  const notice = p.locator(".toast");
  await notice.waitFor({ timeout: 45000 }).catch(async () => {
    throw Error(
      "No MP4 completion message. " +
        (await p
          .locator("progress")
          .evaluateAll((nodes) => nodes.map((n) => n.value).join(", "))),
    );
  });
  assert.equal(await notice.innerText(), "MP4 saved");
  const output = path.join(dir, name + ".mp4");
  assert.deepEqual(staged(), before);
  const streams = fs.readFileSync(output).toString("latin1");
  assert.ok(streams.includes("avc1") && streams.includes("mp4a"));
  const rgb = run(
    "-i",
    output,
    "-vf",
    "crop=2:2:640:360",
    "-pix_fmt",
    "rgb24",
    "-f",
    "rawvideo",
    "pipe:1",
  );
  assert.equal(rgb.length, 30 * 12);
  assert.ok(rgb[0] > rgb[2] + 100, "Pan must start in the red half");
  assert.ok(rgb.at(-1) > rgb.at(-3) + 100, "Pan must end in the blue half");
  const audio = run(
    "-i",
    output,
    "-map",
    "0:a:0",
    "-ac",
    "1",
    "-ar",
    "8000",
    "-f",
    "s16le",
    "pipe:1",
  );
  assert.ok(
    audio.length >= 15000 && audio.length < 21000,
    "Audio duration must follow video",
  );
  for (const offset of [1000, 13000]) {
    let peak = 0;
    for (let i = offset; i < offset + 1000; i += 2)
      peak = Math.max(peak, Math.abs(audio.readInt16LE(i)));
    assert.ok(peak > 200, "Music must loop until the last quarter");
  }
  await p.getByTitle("Home", { exact: true }).click();
  console.log(
    "Decoded MP4, 30 moving frames, red to blue pan, H.264 and looped AAC sound passed",
  );
}
