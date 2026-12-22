import React, { useRef, useState } from "react";
import {
  ImagePlus,
  Shapes,
  Workflow,
  Trash2,
  Move,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { Illustrations } from "./illustrations";
import { DrawingEditor } from "./drawingTools";
import { defaultDrawing } from "./drawingModel";
import { bitmap, clean, dataURL } from "./model";
import { rectangle } from "./ranges";
import { keyAt } from "./workbookTools";
export function sheetImages(ws, wb, descriptions = []) {
  let index = 0;
  const pictures = [];
  for (const { imageId, range } of ws.getImages().slice(0, 200)) {
    const alt = descriptions[index++] || "";
    const img = wb.getImage(Number(imageId));
    if (
      !img?.buffer ||
      !["png", "jpg", "jpeg"].includes(img.extension) ||
      img.buffer.length > 12000000
    )
      continue;
    const a = range.tl;
    if (!a || !Number.isInteger(a.nativeCol) || !Number.isInteger(a.nativeRow))
      continue;
    const key = keyAt(a.nativeCol, a.nativeRow);
    if (!rectangle(key)) continue;
    const mime = img.extension === "png" ? "png" : "jpeg";
    const bytes = new Uint8Array(img.buffer);
    let binary = "";
    for (let i = 0; i < bytes.length; i += 16384)
      binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
    const width = range.ext?.width || (range.br?.col - a.col) * 110 || 110;
    const height = range.ext?.height || (range.br?.row - a.row) * 28 || 80;
    pictures.push({
      alt,
      key,
      src: "data:image/" + mime + ";base64," + btoa(binary),
      width: Math.max(1, Math.min(1600, width)),
      height: Math.max(1, Math.min(1600, height)),
    });
  }
  return pictures;
}
export function PictureInsert({ p, action }) {
  const file = useRef<HTMLInputElement>(null),
    [drawing, set] = useState("");
  const { s, change, cell, notice } = p;
  async function insert(src, width) {
    try {
      const images = s.pictures || [];
      if (images.length >= 200 || src.length > 16000000)
        throw Error("Use up to 200 pictures of 12 MB each");
      const image = await bitmap(src);
      const size = Math.min(
        1,
        width / image.naturalWidth,
        500 / image.naturalHeight,
      );
      change({
        pictures: [
          ...images,
          {
            key: cell,
            src,
            width: Math.max(1, Math.round(image.naturalWidth * size)),
            height: Math.max(1, Math.round(image.naturalHeight * size)),
          },
        ],
      });
    } catch (e) {
      notice(e.message || "Cannot read image");
    }
  }
  const cmd = (_, html) => {
    const holder = document.createElement("template");
    holder.innerHTML = clean(html);
    const img = holder.content.querySelector("img");
    if (img) insert(img.src, Number(img.getAttribute("width")) || 320);
  };
  return (
    <>
      <input
        type="file"
        hidden
        ref={file}
        accept="image/png,image/jpeg"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          if (
            f.size > 12000000 ||
            !["image/png", "image/jpeg"].includes(f.type)
          )
            return notice("Choose a PNG or JPEG up to 12 MB");
          await insert(await dataURL(f), 240);
        }}
      />
      {action(ImagePlus, "Pictures", () => file.current.click())}
      <div className="srStack">
        <Illustrations button={action} cmd={cmd} notice={notice} />
      </div>
      <div className="srStack">
        {action(Shapes, "Shapes", () => set("Rectangle"))}
        {action(Workflow, "Diagram", () => set("Process"))}
      </div>
      {drawing && (
        <DrawingEditor
          initial={defaultDrawing(drawing)}
          cmd={cmd}
          target={null}
          el={null}
          sync={null}
          notice={notice}
          close={() => set("")}
        />
      )}
    </>
  );
}
export function ArrangePictures({ p, action }) {
  const { s, change, cell } = p,
    images = s.pictures || [];
  const [selected, pick] = useState(0);
  if (!images.length) return <small>Insert a picture to arrange it</small>;
  const i = Math.min(selected, images.length - 1),
    item = images[i];
  const patch = (o) =>
    change({ pictures: images.map((m, n) => (n === i ? { ...m, ...o } : m)) });
  function move(to) {
    const pictures = images.slice();
    pictures.splice(i, 1);
    pictures.splice(to, 0, item);
    pick(to);
    change({ pictures });
  }
  return (
    <>
      <div className="srStack">
        <select
          aria-label="Selected picture"
          value={i}
          onChange={(e) => pick(+e.target.value)}
        >
          {images.map((m, n) => (
            <option key={n} value={n}>
              {n + 1} · {m.key}
            </option>
          ))}
        </select>
        <input
          aria-label="Picture alt text"
          placeholder="Alt text"
          value={item.alt || ""}
          onChange={(e) => patch({ alt: e.target.value })}
          style={{ width: 128 }}
        />
        <input
          type="range"
          aria-label="Picture width"
          min={12}
          max={Math.max(
            12,
            Math.min(700, Math.floor((1600 * item.width) / item.height)),
          )}
          value={item.width}
          onChange={(e) =>
            patch({
              width: +e.target.value,
              height: Math.max(
                1,
                Math.min(
                  1600,
                  Math.round((item.height * +e.target.value) / item.width),
                ),
              ),
            })
          }
        />
      </div>
      {action(Move, "Move to cell", () => patch({ key: cell }))}
      <div className="srStack">
        {action(
          ChevronUp,
          "Bring forward",
          () => move(Math.min(i + 1, images.length - 1)),
          true,
        )}
        {action(
          ChevronDown,
          "Send backward",
          () => move(Math.max(0, i - 1)),
          true,
        )}
        {action(
          Trash2,
          "Remove picture",
          () => change({ pictures: images.filter((_, n) => n !== i) }),
          true,
        )}
      </div>
    </>
  );
}
export function CellPictures({ images, k }) {
  return images?.map((item, i) =>
    item.key === k ? (
      <img
        className="sheetPicture" data-picture={i} draggable
        key={i}
        src={item.src}
        alt={item.alt || "Picture " + (i + 1)}
        style={{ width: item.width, height: item.height, zIndex: i + 1 }}
      />
    ) : null,
  );
}
