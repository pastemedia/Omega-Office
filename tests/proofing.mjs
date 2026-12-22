import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import JSZip from "jszip";
import Excel from "exceljs";
import { setTimeout as delay } from "node:timers/promises";
export async function proofing(p, dir, native) {
  const label = (k) => p.getByLabel(k, { exact: true });
  const title = (k) => p.getByTitle(k, { exact: true }).first().click();
  const click = (k) => p.getByText(k, { exact: true }).first().click();
  const dialog = p.getByRole("dialog", { name: "Spelling review" });
  const action = (k) =>
    dialog.getByRole("button", { name: k, exact: true }).click();
  const inputs = [
    { html: "<p>We <b>rec</b><i>ieve</i> mail.</p><p>We recieve mail.</p>" },
    [
      {
        name: "Mail",
        chart: "",
        styles: {},
        widths: [22, 22, 22],
        cells: {
          A1: "We recieve mail.",
          A2: "recieve",
          B1: '="recieve"',
          B2: "recieve",
          C1: 42,
        },
        locked: ["B2"],
      },
    ],
    [
      {
        bg: "#ffffff",
        notes: "We recieve mail.",
        items: [
          {
            x: 40,
            y: 60,
            w: 600,
            h: 150,
            text: "We recieve mail.",
            color: "#222222",
            size: 36,
          },
        ],
      },
    ],
  ];
  for (const [type, data] of inputs.entries()) {
    const ext = ["docx", "xlsx", "pptx"][type],
      name = "Proof " + ext;
    const file = path.join(dir, name + ".omega");
    fs.writeFileSync(file, JSON.stringify({ type, data, name }));
    await p.locator("main>input").setInputFiles(file);
    const nav = p.locator([".wrNav nav", ".srTabs nav", ".prNav nav"][type]);
    await nav.getByText("Review", { exact: true }).click();
    async function stage() {
      await title("Spelling");
      await action("Start checking");
      await dialog.locator("mark").waitFor({ timeout: 35000 });
      assert.equal(await dialog.locator("mark").innerText(), "recieve");
      if (process.env.OMEGA_CAPTURE && type === 1)
        await dialog.screenshot({ path: path.join(dir, "Proof.png") });
      await dialog.getByLabel("Replace with").fill("receive");
      await action("Change all remaining");
      await dialog.getByText("Review complete", { exact: true }).waitFor();
      await dialog.getByText("2 pending", { exact: true }).waitFor();
    }
    async function verify(word) {
      const text =
        type === 0
          ? await p.locator(".page").innerText()
          : type === 1
            ? await label("A1").inputValue()
            : await label("Quick notes").inputValue();
      assert.ok(text.includes(word), text);
    }
    await stage();
    await action("Cancel");
    await verify("recieve");
    await stage();
    await action("Apply changes");
    await verify("receive");
    await title("Undo");
    await verify("recieve");
    await title("Redo");
    await verify("receive");
    if (!type) assert.equal(await p.locator(".page i").innerText(), "eive");
    const out = path.join(dir, name + "." + ext);
    await label("Project name").fill(name);
    if (type === 2) await nav.getByText("File", { exact: true }).click();
    else await click("Export");
    const dl = native ? null : p.waitForEvent("download");
    if (type === 2)
      await p.locator(".prBand").getByTitle("PPTX", { exact: true }).click();
    else await click(ext.toUpperCase());
    if (dl) await (await dl).saveAs(out);
    for (let i = 0; i < 120 && !fs.existsSync(out); i++) await delay(100);
    const zip = await JSZip.loadAsync(fs.readFileSync(out));
    const xml = (f) => zip.file(f).async("string");
    if (!type)
      assert.match(
        (await xml("word/document.xml")).replace(/<[^>]+>/g, ""),
        /receive mail.*receive mail/,
      );
    if (type === 1) {
      const wb = new Excel.Workbook();
      await wb.xlsx.readFile(out);
      const cell = (id) => wb.worksheets[0].getCell(id);
      assert.equal(cell("A2").value, "receive");
      assert.equal(cell("B1").formula, '"recieve"');
      assert.equal(cell("B2").value, "recieve");
      assert.equal(cell("C1").value, 42);
    }
    if (type === 2)
      for (const part of ["slides/slide1", "notesSlides/notesSlide1"])
        assert.match(await xml("ppt/" + part + ".xml"), /receive mail/);
    await title("Home");
    console.log(
      ext +
        " offline spelling, cancel, change all, undo, redo and export passed",
    );
  }

  const unknown = Array.from("abcdefghijklmnopq", (c) => "qzxx" + c);
  const longFile = path.join(dir, "Long proof.omega");
  fs.writeFileSync(
    longFile,
    JSON.stringify({
      type: 0,
      name: "Long proof",
      data: {
        html:
          "<p>" +
          unknown.join(" ") +
          "</p><p>" +
          Array.from({ length: 19 }, (_, i) => "recieve " + i).join(" ") +
          "</p>",
      },
    }),
  );
  await p.locator("main>input").setInputFiles(longFile);
  await p.locator(".wrNav nav").getByText("Review", { exact: true }).click();
  await title("Spelling");
  await action("Start checking");
  for (const word of unknown) {
    await dialog.locator("mark").filter({ hasText: word }).waitFor();
    await action("Ignore all");
  }
  await action("Ignore once");
  await dialog.getByLabel("Replace with").fill("receive");
  await action("Change all remaining");
  await action("18 pending");
  await action("Next");
  await dialog.getByRole("button", { name: "Remove" }).last().click();
  await dialog.getByText("17 pending").waitFor();
  await action("Apply changes");
  const result = await p.locator(".page").innerText();
  assert.ok(
    result.includes("recieve 0 receive 1") && result.endsWith("recieve 18"),
    result,
  );
  assert.equal(result.match(/receive/g).length, 17);
  await title("Home");
  console.log(
    "Spelling beyond sixteen distinct words, ignore once, review and removal passed",
  );
}
