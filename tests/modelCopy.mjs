import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import assert from "node:assert/strict";

export async function modelCopy(p, dir, native, bytes) {
  const file = path.join(dir, "Inputs.xlsx"),
    out = path.join(dir, "Inputs - Edited.xlsx");
  const z = await JSZip.loadAsync(bytes);
  const sheet = "xl/worksheets/sheet1.xml";
  const xml = await z.file(sheet).async("string");
  // Keep the real model intact and add plain inputs to its empty front sheet.
  z.file(
    sheet,
    xml
      .replace('ref="A1"', 'ref="A1:C2"')
      .replace(
        "<sheetData/>",
        '<sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Project</t></is></c><c r="B1" t="inlineStr"><is><t>Quantity</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>Leaflets</t></is></c><c r="B2"><v>250</v></c><c r="C2"><f>B2*2</f><v>500</v></c></row></sheetData>',
      ),
  );
  const original = await z.generateAsync({ type: "nodebuffer" });
  fs.writeFileSync(file, original);
  const open = (f) => p.locator("main>input").setInputFiles(f);
  const label = (t) => p.getByLabel(t, { exact: true });
  const click = (t) => p.getByText(t, { exact: true }).first().click();
  const edit = async (cell, v) => {
    await label(cell).fill(v);
    await label(cell).blur();
  };
  const review = async () => {
    await click("Export");
    await click("Power Pivot copy");
  };
  const modal = p.getByRole("dialog", { name: "Power Pivot copy" });
  const home = () => p.getByTitle("Home", { exact: true }).click();
  await open(file);
  await p
    .getByText(/Power Pivot data is omitted/)
    .first()
    .waitFor();
  await edit("C2", "=B2*3");
  await review();
  assert.match(await modal.getByRole("alert").innerText(), /C2/);
  await p.keyboard.press("Escape");
  await modal.waitFor({ state: "detached" });
  await edit("C2", "=B2*2");
  await edit("A2", "Cards & labels");
  await edit("B2", "375");
  await edit("D2", "extra");
  await review();
  assert.match(await modal.getByRole("alert").innerText(), /D2/);
  assert.ok(await modal.getByText("Save Power Pivot copy").isDisabled());
  await modal.getByText("Cancel").click();
  await edit("D2", "");
  await review();
  await modal.getByText("2 changed cells").waitFor();
  assert.deepEqual(await modal.locator("tbody tr").allTextContents(), [
    "TheSheet · A2LeafletsCards & labels",
    "TheSheet · B2250375",
  ]);
  if (!native && process.env.OMEGA_CAPTURE)
    await p.screenshot({ path: path.join(dir, "review.png") });
  await modal.getByText("Cancel").click();
  assert.ok(!fs.existsSync(out));
  await review();
  await modal.getByText("2 changed cells").waitFor();
  const dl = native ? null : p.waitForEvent("download");
  await click("Save Power Pivot copy");
  if (dl) await (await dl).saveAs(out);
  await modal.waitFor({ state: "detached" });
  assert.deepEqual(fs.readFileSync(file), original);
  const result = fs.readFileSync(out);
  const copy = await JSZip.loadAsync(result, { checkCRC32: true });
  assert.ok(copy.file("xl/model/item.data"));
  for (const [key, part] of Object.entries(z.files)) {
    if (part.dir || key === sheet || key === "xl/workbook.xml") continue;
    assert.deepEqual(
      await copy.file(key).async("nodebuffer"),
      await part.async("nodebuffer"),
      key,
    );
  }
  const ws = await copy.file(sheet).async("string");
  assert.match(ws, /Cards &amp; labels/);
  assert.match(ws, /<v>375<\/v>/);
  assert.match(ws, /<f>B2\*2<\/f>/);
  assert.match(
    await copy.file("xl/workbook.xml").async("string"),
    /fullCalcOnLoad="1"/,
  );
  await home();
  await open(out);
  assert.equal(await label("A2").inputValue(), "Cards & labels");
  assert.equal(await label("B2").inputValue(), "375");
  assert.equal(await label("C2").inputValue(), "750");
  await home();
  console.log(
    "Power Pivot grid copy, unsupported cell guard, formula recalculation and native model byte preservation passed",
  );
  return result;
}
