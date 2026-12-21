import assert from "node:assert/strict";
// Provide synthetic tracks. No microphone or desktop is accessed on test machines.
export async function capture(p) {
  await p.evaluate(() => {
    const sources = [];
    const ctx = new AudioContext();
    const tone = ctx.createOscillator();
    const out = ctx.createMediaStreamDestination();
    tone.connect(out);
    tone.start();
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 180;
    const brush = canvas.getContext("2d");
    const redraw = setInterval(() => {
      brush.fillStyle = "hsl(" + (Date.now() % 360) + ",70%,45%)";
      brush.fillRect(0, 0, 320, 180);
    }, 40);
    const tracks = (s) => {
      sources.push(...s.getTracks());
      return s;
    };
    Object.defineProperties(navigator.mediaDevices, {
      getDisplayMedia: {
        configurable: true,
        value: async () => tracks(canvas.captureStream(20)),
      },
      getUserMedia: {
        configurable: true,
        value: async () => {
          await ctx.resume();
          return tracks(out.stream.clone());
        },
      },
    });
    window.endTestMedia = () => {
      clearInterval(redraw);
      tone.stop();
      ctx.close();
      delete navigator.mediaDevices.getDisplayMedia;
      delete navigator.mediaDevices.getUserMedia;
      delete window.endTestMedia;
      return sources.map((t) => t.readyState);
    };
  });
  try {
    await p.locator(".prNav nav").getByText("Record", { exact: true }).click();
    const record = async (name, discard = false) => {
      await p.getByTitle(name, { exact: true }).click();
      await p.getByText("Stop and keep", { exact: true }).waitFor();
      await p.waitForTimeout(850);
      await p
        .locator(".captureDialog")
        .getByText(discard ? "Discard" : "Stop and keep", { exact: true })
        .click();
      await p.locator(".captureDialog").waitFor({ state: "detached" });
    };
    await record("Record narration", true);
    await record("Record narration");
    await p.locator(".track.voice audio").waitFor({ state: "attached" });
    assert.ok(
      await p
        .locator(".track.voice audio")
        .evaluate((el) => el.src.startsWith("data:audio/webm")),
    );
    const count = await p.locator(".timeline>button").count();
    await record("Screen recording");
    assert.equal(await p.locator(".timeline>button").count(), count + 1);
    await p.getByText("Screen.webm", { exact: true }).first().waitFor();
  } finally {
    const states = await p.evaluate(() => window.endTestMedia());
    assert.ok(states.every((t) => t === "ended"));
  }
  console.log(
    "Synthetic microphone, cancel, screen recording and track cleanup passed",
  );
}
