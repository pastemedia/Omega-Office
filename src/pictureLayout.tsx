import React from "react";
import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  BringToFront,
  SendToBack,
  PanelRightOpen,
} from "lucide-react";
const part = (node, key) => node?.getElementsByTagNameNS("*", key)[0];
const clamp = (v: number) =>
  Math.min(2147483646, Math.max(1, Math.round(v) || 1));
export function place(img: HTMLImageElement, side: string, flow: string) {
  const layered = flow === "front" || flow === "behind";
  if (side === "center" && ["square", "tight"].includes(flow)) flow = "top";
  img.dataset.align = side;
  img.dataset.flow = flow;
  const gap = Math.max(0, Math.min(50, +img.dataset.gap || 0)) + "mm";
  const order = clamp(+img.dataset.layer || 1);
  if (!img.style.width) img.style.width = "43%";
  Object.assign(img.style, {
    cssFloat: layered || flow === "top" ? "none" : side,
    display: layered || flow === "top" ? "block" : "",
    clear: flow === "top" ? "both" : "",
    shapeOutside: flow === "tight" ? "ellipse(50% 50%)" : "none",
    margin:
      flow === "top"
        ? gap +
          " " +
          (side === "right" ? "0" : "auto") +
          " " +
          gap +
          " " +
          (side === "left" ? "0" : "auto")
        : gap,
    position: layered ? "absolute" : "",
    zIndex: layered
      ? String(flow === "behind" ? order - 2147483647 : order)
      : "",
    left: layered
      ? side === "center"
        ? "50%"
        : side === "left"
          ? "0"
          : ""
      : "",
    right: layered && side === "right" ? "0" : "",
    transform: layered && side === "center" ? "translateX(-50%)" : "",
  });
}
export function restorePictures(root, xml, layout) {
  const pictures = Array.from<HTMLImageElement>(root.querySelectorAll("img"));
  const drawings = Array.from<Element>(
    xml.getElementsByTagNameNS("*", "drawing"),
  ).filter((n) => part(n, "pic"));
  if (drawings.length !== pictures.length) return;
  pictures.forEach((img, i) => {
    const drawing = drawings[i],
      anchor = part(drawing, "anchor"),
      extent = part(drawing, "extent");
    const w = Number(extent?.getAttribute("cx")) / 9525;
    if (w > 0)
      img.style.width =
        Math.min(
          100,
          Math.round(((w * (layout.columns || 1)) / 570) * 10000) / 100,
        ) + "%";
    const label = part(drawing, "docPr");
    if (label?.getAttribute("descr")) img.alt = label.getAttribute("descr");
    if (label?.getAttribute("title")) img.title = label.getAttribute("title");
    if (!anchor) return;
    const h = part(anchor, "positionH"),
      align = part(h, "align")?.textContent;
    const relative = h?.getAttribute("relativeFrom");
    img.dataset.anchor = ["page", "margin"].includes(relative)
      ? relative
      : "paragraph";
    img.dataset.layer = String(clamp(+anchor.getAttribute("relativeHeight")));
    img.dataset.gap = String(
      Math.min(
        50,
        Math.max(0, Math.round(+anchor.getAttribute("distL") / 36000) || 0),
      ),
    );
    const flow = part(anchor, "wrapNone")
      ? /^(1|true)$/.test(anchor.getAttribute("behindDoc"))
        ? "behind"
        : "front"
      : part(anchor, "wrapTopAndBottom")
        ? "top"
        : part(anchor, "wrapTight")
          ? "tight"
          : "square";
    place(
      img,
      ["left", "right", "center"].includes(align) ? align : "left",
      flow,
    );
  });
}
export function Arrange({
  el,
  picture,
  choose,
  inspect,
  button,
  sync,
  notice,
}) {
  function edit(side, order = 0) {
    if (!picture || !el.current.contains(picture)) {
      inspect("", "Picture selection");
      return notice("Select a picture in the panel first");
    }
    const d = picture.dataset;
    if (order) {
      const images = Array.from<HTMLImageElement>(
        el.current.querySelectorAll(
          'img[data-flow="front"],img[data-flow="behind"]',
        ),
      )
        .filter(
          (n) =>
            n !== picture &&
            n.dataset.flow === (d.flow === "behind" ? "behind" : "front"),
        )
        .sort((a, b) => +a.dataset.layer - +b.dataset.layer);
      if (order > 0) images.push(picture);
      else images.unshift(picture);
      images.forEach((n, i) => {
        n.dataset.layer = String(i + 1);
        place(
          n,
          n.dataset.align ||
            (n.style.cssFloat === "right" && "right") ||
            "left",
          n.dataset.flow === "behind" ? "behind" : "front",
        );
      });
    } else place(picture, side, d.flow || "square");
    sync();
  }
  return (
    <div className="wrGroup" aria-label="Arrange">
      <div>
        {button(PanelRightOpen, "Selection pane", () =>
          inspect("", "Picture selection"),
        )}
        {button(AlignLeft, "Align picture left", () => edit("left"))}
        {button(AlignCenter, "Center picture", () => edit("center"))}
        {button(AlignRight, "Align picture right", () => edit("right"))}
        {button(BringToFront, "Bring to front", () => edit(null, 1))}
        {button(SendToBack, "Send to back", () => edit(null, -1))}
      </div>
      <small>Arrange</small>
    </div>
  );
}
