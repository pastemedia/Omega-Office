import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
export async function photoWorkflow(p, dir, native = false) {
  const title = (t) => p.getByTitle(t, { exact: true }).first();
  const key = (k) => p.keyboard.press(k);
  const drop = async (selector) =>
    p
      .locator(selector)
      .first()
      .evaluate(async (target) => {
        const c = document.createElement("canvas");
        c.width = 160;
        c.height = 100;
        const ctx = c.getContext("2d");
        ctx.fillStyle = "red";
        ctx.fillRect(0, 0, 80, 100);
        ctx.fillStyle = "blue";
        ctx.fillRect(80, 0, 80, 100);
        const dt = new DataTransfer();
        dt.items.add(
          new File([await new Promise((r) => c.toBlob(r))], "Colors.png", {
            type: "image/png",
          }),
        );
        const box = target.getBoundingClientRect();
        target.dispatchEvent(
          new DragEvent("drop", {
            bubbles: true,
            cancelable: true,
            dataTransfer: dt,
            clientX: box.left + box.width / 2,
            clientY: box.top + box.height / 2,
          }),
        );
      });
  for (const [i, target] of [
    ".manuscriptStage .page",
    'td[data-cell="B2"]',
    ".stage.slides .slide",
    ".empty",
  ].entries()) {
    await p.locator(".launch button").nth(i).click();
    await key("F1");
    await p.getByRole("dialog", { name: "Keyboard shortcuts" }).waitFor();
    await key("Escape");
    if (i === 0) {
      await p.locator(target).click();
      await p.keyboard.insertText("First paragraph");
      await key("Enter");
      await p.keyboard.insertText("Second paragraph");
      await drop(target + " p:last-child");
    } else await drop(target);
    const pic = p
      .locator(
        [
          ".manuscriptStage .page img",
          "td[data-cell] .sheetPicture",
          ".stage.slides .item img",
          ".timeline button img",
        ][i],
      )
      .first();
    if (i < 3) {
      await pic.waitFor();
      const before = await pic.boundingBox();
      const handle = p.getByLabel("Resize picture");
      await handle.waitFor();
      const box = await handle.boundingBox();
      await p.mouse.move(box.x + 7, box.y + 7);
      await p.mouse.down();
      await p.mouse.move(box.x + 47, box.y + 26, { steps: 5 });
      await p.mouse.up();
      await p.waitForFunction(
        ({ selector, w }) =>
          document.querySelector(selector).getBoundingClientRect().width >
          w + 8,
        {
          selector: [
            ".manuscriptStage .page img",
            "td .sheetPicture",
            ".stage.slides .item img",
          ][i],
          w: before.width,
        },
      );
    } else
      await p.getByTitle("Crop and adjust picture", { exact: false }).waitFor();

    await key("Control+Alt+f");
    const modal = p.getByRole("dialog", { name: "Picture Format" });
    await modal.waitFor();
    await modal.getByLabel("Right crop").fill("50");
    await modal.getByLabel("Grayscale").fill("100");
    await modal.getByText("Apply picture").click();
    await modal.waitFor({ state: "hidden" });
    if (i < 3) {
      const [w, h, r, g, b] = await pic.evaluate(async (img) => {
        await img.decode();
        const c = document.createElement("canvas"),
          ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0);
        return [
          img.naturalWidth,
          img.naturalHeight,
          ...ctx.getImageData(20, 20, 1, 1).data,
        ];
      });
      assert.deepEqual([w, h], [80, 100]);
      assert.ok(r === g && g === b && r > 30 && r < 90);
    }
    if (i === 0) {
      await key("Control+z");
      await p.waitForFunction(
        () =>
          document.querySelector(".manuscriptStage .page img")?.naturalWidth ===
          160,
      );
      await key("Control+Shift+z");
      await p.waitForFunction(
        () =>
          document.querySelector(".manuscriptStage .page img")?.naturalWidth ===
          80,
      );
    }
    if (i === 0) {
      await p.locator(target + " p:last-child img").waitFor();
      await pic.dragTo(p.locator(target + " p").first(), {
        targetPosition: { x: 5, y: 9 },
      });
      await p.locator(target + " p:first-child img").waitFor();
      assert.equal(await pic.count(), 1);
    }
    if (i === 1) {
      await pic.dragTo(p.locator('td[data-cell="G9"]'));
      await p.locator('[data-cell="G9"] .sheetPicture').waitFor();
      const cell = p.getByLabel("A1", { exact: true });
      await cell.focus();
      await key("Control+b");
      assert.equal(
        await cell.evaluate((e) => getComputedStyle(e).fontWeight),
        "700",
      );
    }
    if (i === 2) {
      await key("Control+d");
      assert.equal(await p.locator(".stage.slides .item img").count(), 2);
      await key("Delete");
      assert.equal(await p.locator(".stage.slides .item img").count(), 1);
    }
    if (i < 3) {
      const ext = ["docx", "xlsx", "pptx"][i],
        name = "Formatted picture " + i;
      await p.getByLabel("Project name", { exact: true }).fill(name);
      await key("Control+Shift+s");
      const dl = native ? null : p.waitForEvent("download");
      await p
        .locator(".dochead .menu")
        .getByText(ext.toUpperCase(), { exact: true })
        .click();
      const file = path.join(dir, name + "." + ext);
      if (dl) await (await dl).saveAs(file);
      for (let t = 0; t < 100 && !fs.existsSync(file); t++) await delay(100);
      const z = await JSZip.loadAsync(fs.readFileSync(file));
      const dims = await Promise.all(
        z.file(/\/media\/.*\.png$/i).map(async (entry) => {
          const png = await entry.async("nodebuffer");
          return [png.readUInt32BE(16), png.readUInt32BE(20)].join("x");
        }),
      );
      assert.ok(dims.includes("80x100"), ext + " cropped image " + dims);
    }
    await title("Home").click();
    console.log(
      ["Writer", "Sheets", "Slides", "Video"][i],
      "picture drop, formatting and shortcuts passed",
    );
  }
}
